import { useEffect, useMemo, useRef, useState } from 'react';
import {
  APILoadingStatus,
  AdvancedMarker,
  Map as GoogleMap,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  Clock,
  Crosshair,
  Gauge,
  Maximize2,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Route,
} from 'lucide-react';
import {
  buildCumulativeDistances,
  formatRemainingDuration,
  getTrackingState,
  interpolateAlongPath,
  parseDurationToMinutes,
  resetTrackingState,
  saveTrackingState,
  type TripTrackingState,
} from '../services/trackingStorage';
import type { BookingRecord } from '../types/travel';

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

interface LiveTripMapProps {
  booking: BookingRecord;
  compact?: boolean;
  onStatusChange?: (bookingId: string, status: BookingRecord['status']) => void;
}

const DEFAULT_SOUTH_INDIA_CENTER: google.maps.LatLngLiteral = {
  lat: 12.25,
  lng: 79.1,
};

function sanitizeEndpoint(label: string): string {
  const cleaned = label.replace(/—.*$/, '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Chennai, Tamil Nadu, India';
  if (/india$/i.test(cleaned)) return cleaned;
  return `${cleaned}, India`;
}

function getRouteEndpoints(booking: BookingRecord): { origin: string; destination: string } {
  const origin = sanitizeEndpoint(booking.pickup);
  if (booking.tripType === 'local') {
    const baseCity = booking.pickup.replace(/—.*$/, '').replace(/Airport.*$/i, '').trim() || 'Chennai';
    return {
      origin: `${baseCity} Central, India`,
      destination: `${baseCity} International Airport, India`,
    };
  }
  const destination = sanitizeEndpoint(booking.drop);
  return { origin, destination };
}

function isQuotaError(err: unknown): boolean {
  const raw = String((err as { message?: string; status?: string })?.message ?? err ?? '');
  const status = String((err as { status?: string })?.status ?? '');
  return (
    raw.includes('RESOURCE_EXHAUSTED') ||
    raw.includes('OVER_QUERY_LIMIT') ||
    raw.includes('429') ||
    status.includes('RESOURCE_EXHAUSTED') ||
    status.includes('OVER_QUERY_LIMIT')
  );
}

interface RouteTrackerLayerProps {
  bookingId: string;
  originKey: string;
  destinationKey: string;
  isTripActive: boolean;
  status: BookingRecord['status'];
  followVehicle: boolean;
  fitSignal: number;
  tracking: TripTrackingState;
  onRouteLoaded: (distanceKm: number, durationMins: number) => void;
  onTick: (nextProgress: number, nextSpeedKmh: number) => void;
  onError: (message: string | null) => void;
  onLoadingChange: (loading: boolean) => void;
}

function RouteTrackerLayer({
  bookingId,
  originKey,
  destinationKey,
  isTripActive,
  status,
  followVehicle,
  fitSignal,
  tracking,
  onRouteLoaded,
  onTick,
  onError,
  onLoadingChange,
}: RouteTrackerLayerProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const routePolylinesRef = useRef<google.maps.Polyline[]>([]);
  const coveredPolylineRef = useRef<google.maps.Polyline | null>(null);
  const routeViewportRef = useRef<google.maps.LatLngBounds | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);

  const onRouteLoadedRef = useRef(onRouteLoaded);
  const onTickRef = useRef(onTick);
  const onErrorRef = useRef(onError);
  const onLoadingChangeRef = useRef(onLoadingChange);
  const trackingRef = useRef(tracking);

  useEffect(() => {
    onRouteLoadedRef.current = onRouteLoaded;
    onTickRef.current = onTick;
    onErrorRef.current = onError;
    onLoadingChangeRef.current = onLoadingChange;
    trackingRef.current = tracking;
  });

  const [pathPoints, setPathPoints] = useState<google.maps.LatLngLiteral[]>([]);
  const cumulativeRef = useRef<number[]>([]);

  // Fetch route polyline via modern Route.computeRoutes (zero-legacy, deduplicated)
  useEffect(() => {
    if (!routesLib || !map || !originKey || !destinationKey) {
      return;
    }

    const requestKey = `${originKey}->${destinationKey}:DRIVING`;
    if (lastFetchedKeyRef.current === requestKey) {
      routePolylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      if (coveredPolylineRef.current && coveredPolylineRef.current.getMap() !== map) {
        coveredPolylineRef.current.setMap(map);
      }
      onLoadingChangeRef.current(false);
      return;
    }

    let cancelled = false;
    let activePromise: ComputeRoutesPromise;

    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      routePolylinesRef.current.forEach((p) => p.setMap(null));
      routePolylinesRef.current = [];
      if (coveredPolylineRef.current) {
        coveredPolylineRef.current.setMap(null);
        coveredPolylineRef.current = null;
      }
      routeViewportRef.current = null;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: originKey,
        destination: destinationKey,
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onErrorRef.current(null);
    onLoadingChangeRef.current(true);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onLoadingChangeRef.current(false);

        const primaryRoute = routes?.[0];
        if (!primaryRoute || !primaryRoute.path || primaryRoute.path.length === 0) {
          onErrorRef.current('Unable to resolve a driving route for these locations.');
          return;
        }

        // Convert SDK LatLng points to plain POJO literals for smooth interpolation
        const normalizedPath: google.maps.LatLngLiteral[] = primaryRoute.path.map(
          (pt: google.maps.LatLng | google.maps.LatLngLiteral) => {
            if (typeof pt.lat === 'function' && typeof pt.lng === 'function') {
              return { lat: pt.lat(), lng: pt.lng() };
            }
            const literal = pt as google.maps.LatLngLiteral;
            return { lat: Number(literal.lat), lng: Number(literal.lng) };
          }
        );

        cumulativeRef.current = buildCumulativeDistances(normalizedPath);
        setPathPoints(normalizedPath);

        // Render base route polyline via native createPolylines()
        const basePolylines = primaryRoute.createPolylines();
        basePolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#0b1428',
            strokeOpacity: 0.45,
            strokeWeight: 5,
            zIndex: 1,
          });
          polyline.setMap(map);
        });
        routePolylinesRef.current = basePolylines;

        // Render gold progress overlay polyline
        coveredPolylineRef.current = new google.maps.Polyline({
          path: [],
          strokeColor: '#eab308',
          strokeOpacity: 0.95,
          strokeWeight: 6,
          zIndex: 4,
          map,
        });

        if (primaryRoute.viewport) {
          routeViewportRef.current = primaryRoute.viewport;
          map.fitBounds(primaryRoute.viewport, 44);
        }

        const km = Math.max(1, (primaryRoute.distanceMeters ?? 0) / 1000);
        const mins = Math.max(10, (primaryRoute.durationMillis ?? 0) / 60000);
        onRouteLoadedRef.current(km, mins);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        // Latch request key on failure so we never enter an auto-retry loop
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onLoadingChangeRef.current(false);

        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Error computing live trip route:', err);
        onErrorRef.current(
          'Unable to load route data right now. Please check your connection or try again later.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originKey, destinationKey]);

  // Clean up imperative overlays strictly on unmount
  useEffect(() => {
    return () => {
      routePolylinesRef.current.forEach((p) => p.setMap(null));
      routePolylinesRef.current = [];
      if (coveredPolylineRef.current) {
        coveredPolylineRef.current.setMap(null);
        coveredPolylineRef.current = null;
      }
    };
  }, []);

  // Re-fit full route bounds when user clicks "Fit Route"
  useEffect(() => {
    if (fitSignal === 0 || !map || !routeViewportRef.current) return;
    map.fitBounds(routeViewportRef.current, 44);
  }, [fitSignal, map]);

  // Real-time vehicle simulation tick along the route polyline
  useEffect(() => {
    if (!isTripActive || tracking.isPaused || pathPoints.length < 2) return;

    const intervalId = window.setInterval(() => {
      const current = trackingRef.current;
      if (current.progress >= 1) {
        onTickRef.current(1, 0);
        return;
      }

      // Smooth realistic simulated speed progression
      const stepPerTick = status === 'On the Way' ? 0.0048 : 0.002;
      const baseSpeed = status === 'On the Way' ? 66 : 34;
      const jitter = Math.round((Math.random() - 0.5) * 12);
      const nextSpeed = Math.max(20, Math.min(86, baseSpeed + jitter));
      const nextProgress = Math.min(1, current.progress + stepPerTick);

      onTickRef.current(nextProgress, nextProgress >= 1 ? 0 : nextSpeed);
    }, 850);

    return () => window.clearInterval(intervalId);
  }, [bookingId, isTripActive, tracking.isPaused, pathPoints.length, status]);

  const interpolated = useMemo(() => {
    if (pathPoints.length < 2) return null;
    return interpolateAlongPath(pathPoints, cumulativeRef.current, tracking.progress);
  }, [pathPoints, tracking.progress]);

  // Update gold progress polyline behind the vehicle
  useEffect(() => {
    if (!coveredPolylineRef.current || !interpolated) return;
    coveredPolylineRef.current.setPath(interpolated.coveredPath);
  }, [interpolated]);

  // Smoothly pan camera to follow vehicle when enabled
  useEffect(() => {
    if (!followVehicle || !map || !interpolated) return;
    map.panTo(interpolated.position);
  }, [followVehicle, map, interpolated]);

  if (pathPoints.length === 0 || !interpolated) return null;

  const originPos = pathPoints[0];
  const destinationPos = pathPoints[pathPoints.length - 1];

  return (
    <>
      {/* Pickup Origin Marker */}
      <AdvancedMarker position={originPos} title="Pickup Location" zIndex={10}>
        <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#facc15] bg-[#0b1428] text-[11px] font-extrabold text-white shadow-lg">
          P
        </div>
      </AdvancedMarker>

      {/* Drop Destination Marker */}
      <AdvancedMarker position={destinationPos} title="Drop Location" zIndex={10}>
        <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#0b1428] bg-[#facc15] text-[11px] font-extrabold text-[#0b1428] shadow-lg">
          D
        </div>
      </AdvancedMarker>

      {/* Custom Rotating Cab Marker */}
      <AdvancedMarker position={interpolated.position} title="Avighna Cab" zIndex={25}>
        <div
          className="relative flex h-12 w-12 items-center justify-center"
          style={{
            transform: `rotate(${interpolated.heading}deg)`,
            transition: 'transform 0.6s linear',
          }}
        >
          <span
            aria-hidden="true"
            className="absolute h-10 w-10 rounded-full bg-[#facc15]/30 animate-ping"
          />
          <svg
            viewBox="0 0 40 40"
            className="relative h-10 w-10 drop-shadow-[0_4px_8px_rgba(7,13,27,0.55)]"
            aria-hidden="true"
          >
            {/* Wheels */}
            <rect x="8" y="8" width="4" height="7" rx="1.5" fill="#0f172a" />
            <rect x="28" y="8" width="4" height="7" rx="1.5" fill="#0f172a" />
            <rect x="8" y="25" width="4" height="7" rx="1.5" fill="#0f172a" />
            <rect x="28" y="25" width="4" height="7" rx="1.5" fill="#0f172a" />
            {/* Body */}
            <rect
              x="11"
              y="4"
              width="18"
              height="32"
              rx="6"
              fill="#0b1428"
              stroke="#facc15"
              strokeWidth="2"
            />
            {/* Windshield & rear glass */}
            <path d="M14 13 C16 10, 24 10, 26 13 L25 18 L15 18 Z" fill="#38bdf8" opacity="0.88" />
            <path d="M15 26 L25 26 L26 30 C23 32, 17 32, 14 30 Z" fill="#1e293b" />
            {/* Roof taxi sign */}
            <rect x="16" y="19.5" width="8" height="4.5" rx="1.2" fill="#facc15" />
            {/* Headlights */}
            <rect x="13" y="4.5" width="4" height="2" rx="1" fill="#fef08a" />
            <rect x="23" y="4.5" width="4" height="2" rx="1" fill="#fef08a" />
          </svg>
        </div>
      </AdvancedMarker>
    </>
  );
}

export function LiveTripMap({ booking, compact = false }: LiveTripMapProps) {
  const apiStatus = useApiLoadingStatus();
  const hasApiKey = Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);
  const endpoints = useMemo(() => getRouteEndpoints(booking), [booking]);
  const fallbackDurationMins = useMemo(
    () => parseDurationToMinutes(booking.duration, booking.distanceKm),
    [booking.duration, booking.distanceKm]
  );

  const [tracking, setTracking] = useState<TripTrackingState>(() =>
    getTrackingState(
      booking.id,
      booking.status,
      booking.distanceKm,
      fallbackDurationMins
    )
  );
  const [followVehicle, setFollowVehicle] = useState(false);
  const [fitSignal, setFitSignal] = useState(0);
  const [routeLoading, setRouteLoading] = useState(true);
  const [routeError, setRouteError] = useState<string | null>(null);

  // Sync persisted tracking when switching to another booking
  useEffect(() => {
    setTracking(
      getTrackingState(
        booking.id,
        booking.status,
        booking.distanceKm,
        fallbackDurationMins
      )
    );
  }, [booking.id, booking.status, booking.distanceKm, fallbackDurationMins]);

  const isTripActive =
    booking.status === 'Driver Assigned' || booking.status === 'On the Way';

  const handleRouteLoaded = (distanceKm: number, durationMins: number) => {
    setTracking((prev) => {
      const updated: TripTrackingState = {
        ...prev,
        totalDistanceKm: distanceKm,
        totalDurationMins: durationMins,
        updatedAt: Date.now(),
      };
      saveTrackingState(updated);
      return updated;
    });
  };

  const handleTick = (nextProgress: number, nextSpeedKmh: number) => {
    setTracking((prev) => {
      const updated: TripTrackingState = {
        ...prev,
        progress: nextProgress,
        speedKmh: nextSpeedKmh,
        updatedAt: Date.now(),
      };
      saveTrackingState(updated);
      return updated;
    });
  };

  const togglePause = () => {
    setTracking((prev) => {
      const updated: TripTrackingState = {
        ...prev,
        isPaused: !prev.isPaused,
        speedKmh: !prev.isPaused
          ? 0
          : booking.status === 'On the Way'
            ? 64
            : 32,
        updatedAt: Date.now(),
      };
      saveTrackingState(updated);
      return updated;
    });
  };

  const handleRestartSimulation = () => {
    resetTrackingState(booking.id);
    const fresh = getTrackingState(
      booking.id,
      booking.status,
      tracking.totalDistanceKm,
      tracking.totalDurationMins
    );
    const restarted: TripTrackingState = { ...fresh, progress: 0.02, isPaused: false };
    saveTrackingState(restarted);
    setTracking(restarted);
    setFitSignal((v) => v + 1);
  };

  const progressPercent = Math.round(tracking.progress * 100);
  const distanceCoveredKm = tracking.totalDistanceKm * tracking.progress;
  const remainingMins = tracking.totalDurationMins * (1 - tracking.progress);
  const displaySpeed =
    !isTripActive || tracking.isPaused || tracking.progress >= 1
      ? 0
      : tracking.speedKmh;

  const mapFailed =
    !hasApiKey ||
    apiStatus === APILoadingStatus.FAILED ||
    apiStatus === APILoadingStatus.AUTH_FAILURE;

  return (
    <div className="space-y-3">
      {/* Live Telemetry Bar (navy / gold / white) */}
      <div className="rounded-2xl border border-[#0b1428]/15 bg-[#0b1428] p-4 text-white">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              {isTripActive && !tracking.isPaused && tracking.progress < 1 && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#facc15] opacity-75" />
              )}
              <span
                className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                  tracking.progress >= 1
                    ? 'bg-emerald-400'
                    : isTripActive
                      ? 'bg-[#facc15]'
                      : 'bg-slate-400'
                }`}
              />
            </span>
            <span className="text-[11.5px] font-bold tracking-[0.08em] text-[#facc15] uppercase">
              {tracking.progress >= 1
                ? 'Arrived at Destination'
                : booking.status === 'On the Way'
                  ? 'Live GPS · En Route to Drop'
                  : 'Driver Assigned · En Route'}
            </span>
          </div>
          <span className="text-[11px] font-medium text-slate-300 tabular-nums">
            {progressPercent}% complete · Simulated GPS
          </span>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-3 tabular-nums">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#facc15]">
              <Clock className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-[10px] font-bold tracking-[0.06em] text-slate-400 uppercase">
                ETA Remaining
              </div>
              <div className="truncate font-display text-[15px] font-extrabold text-white sm:text-[16px]">
                {formatRemainingDuration(remainingMins)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#facc15]">
              <Gauge className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-[10px] font-bold tracking-[0.06em] text-slate-400 uppercase">
                Current Speed
              </div>
              <div className="truncate font-display text-[15px] font-extrabold text-white sm:text-[16px]">
                {displaySpeed} km/h
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#facc15]">
              <Route className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-[10px] font-bold tracking-[0.06em] text-slate-400 uppercase">
                Distance Covered
              </div>
              <div className="truncate font-display text-[15px] font-extrabold text-white sm:text-[16px]">
                {distanceCoveredKm.toFixed(1)} / {Math.round(tracking.totalDistanceKm)} km
              </div>
            </div>
          </div>
        </div>

        {/* Gold progress rail */}
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/12">
          <div
            className="h-full rounded-full bg-[#facc15] transition-all duration-700 ease-out"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Google Map Container with explicit CSS height (prevents CF2 0x0 collapse) */}
      <div
        className={`relative w-full overflow-hidden rounded-2xl border-2 border-[#0b1428]/15 bg-slate-100 shadow-inner ${
          compact ? 'h-[260px]' : 'h-[320px] sm:h-[360px]'
        }`}
      >
        {mapFailed ? (
          <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center">
            <AlertTriangle className="h-8 w-8 text-[#b45309]" aria-hidden="true" />
            <p className="mt-2 font-display text-[15px] font-bold text-[#0b1428]">
              Live map temporarily unavailable
            </p>
            <p className="mt-1 max-w-sm text-[12.5px] text-slate-600">
              Telemetry continues below. Please check your network or Google Maps API configuration.
            </p>
          </div>
        ) : (
          <GoogleMap
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            defaultCenter={DEFAULT_SOUTH_INDIA_CENTER}
            defaultZoom={7}
            gestureHandling="greedy"
            mapTypeControl={false}
            streetViewControl={false}
            fullscreenControl={false}
            style={{ width: '100%', height: '100%' }}
          >
            <RouteTrackerLayer
              bookingId={booking.id}
              originKey={endpoints.origin}
              destinationKey={endpoints.destination}
              isTripActive={isTripActive}
              status={booking.status}
              followVehicle={followVehicle}
              fitSignal={fitSignal}
              tracking={tracking}
              onRouteLoaded={handleRouteLoaded}
              onTick={handleTick}
              onError={setRouteError}
              onLoadingChange={setRouteLoading}
            />
          </GoogleMap>
        )}

        {/* Loading overlay while route polyline resolves */}
        {!mapFailed && routeLoading && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0b1428]/12 backdrop-blur-[1px]">
            <div className="inline-flex items-center gap-2 rounded-xl bg-[#0b1428] px-4 py-2 text-[12.5px] font-semibold text-white shadow-lg">
              <Navigation className="h-4 w-4 animate-pulse text-[#facc15]" aria-hidden="true" />
              <span>Loading live route...</span>
            </div>
          </div>
        )}

        {/* Non-blocking route error banner */}
        {!mapFailed && routeError && (
          <div className="absolute inset-x-3 top-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/95 px-3.5 py-2 text-[12px] font-semibold text-amber-900 shadow-sm">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>{routeError}</span>
          </div>
        )}

        {/* Floating Map Controls (bottom-left) */}
        {!mapFailed && (
          <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-1.5">
            {isTripActive && (
              <button
                type="button"
                onClick={togglePause}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0b1428]/92 px-3 text-[11.5px] font-bold text-white shadow-md backdrop-blur-xs transition-colors hover:bg-[#0b1428] cursor-pointer"
              >
                {tracking.isPaused ? (
                  <>
                    <Play className="h-3.5 w-3.5 text-[#facc15]" aria-hidden="true" />
                    <span>Resume</span>
                  </>
                ) : (
                  <>
                    <Pause className="h-3.5 w-3.5 text-[#facc15]" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => setFollowVehicle((prev) => !prev)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[11.5px] font-bold shadow-md backdrop-blur-xs transition-colors cursor-pointer ${
                followVehicle
                  ? 'bg-[#facc15] text-[#0b1428]'
                  : 'bg-white/95 text-[#0b1428] hover:bg-white'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Follow Cab</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFollowVehicle(false);
                setFitSignal((v) => v + 1);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/95 px-3 text-[11.5px] font-bold text-[#0b1428] shadow-md backdrop-blur-xs transition-colors hover:bg-white cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Fit Route</span>
            </button>
            {tracking.progress >= 1 && (
              <button
                type="button"
                onClick={handleRestartSimulation}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/95 px-3 text-[11.5px] font-bold text-[#0b1428] shadow-md backdrop-blur-xs transition-colors hover:bg-white cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Replay</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
