import type { TripStatus } from '../types/travel';

const TRACKING_STORAGE_KEY = 'avighna_trip_tracking_v1';

export interface TripTrackingState {
  bookingId: string;
  progress: number; // 0 to 1 along route polyline
  speedKmh: number;
  totalDistanceKm: number;
  totalDurationMins: number;
  isPaused: boolean;
  updatedAt: number; // epoch ms
}

type TrackingStore = Record<string, TripTrackingState>;

function readStore(): TrackingStore {
  try {
    const raw = window.localStorage.getItem(TRACKING_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as TrackingStore) : {};
  } catch {
    return {};
  }
}

function writeStore(store: TrackingStore): void {
  try {
    window.localStorage.setItem(TRACKING_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage errors in restricted browsing contexts
  }
}

export function getTrackingState(
  bookingId: string,
  status: TripStatus,
  fallbackDistanceKm: number,
  fallbackDurationMins: number
): TripTrackingState {
  const store = readStore();
  const existing = store[bookingId];
  const now = Date.now();

  if (!existing) {
    const initialProgress =
      status === 'Completed'
        ? 1
        : status === 'On the Way'
          ? 0.22
          : status === 'Driver Assigned'
            ? 0.04
            : 0;
    const initialSpeed =
      status === 'On the Way' ? 62 : status === 'Driver Assigned' ? 32 : 0;

    const fresh: TripTrackingState = {
      bookingId,
      progress: initialProgress,
      speedKmh: initialSpeed,
      totalDistanceKm: Math.max(1, fallbackDistanceKm),
      totalDurationMins: Math.max(10, fallbackDurationMins),
      isPaused: false,
      updatedAt: now,
    };
    writeStore({ ...store, [bookingId]: fresh });
    return fresh;
  }

  if (status === 'Completed') {
    const done: TripTrackingState = {
      ...existing,
      progress: 1,
      speedKmh: 0,
      updatedAt: now,
    };
    writeStore({ ...store, [bookingId]: done });
    return done;
  }

  // Smoothly advance elapsed simulated progress on reload when trip is active & unpaused
  if (!existing.isPaused && (status === 'Driver Assigned' || status === 'On the Way')) {
    const elapsedSeconds = Math.max(0, Math.min(300, (now - existing.updatedAt) / 1000));
    const ratePerSecond = status === 'On the Way' ? 0.0045 : 0.0018;
    const nextProgress = Math.min(0.99, existing.progress + elapsedSeconds * ratePerSecond);
    const updated: TripTrackingState = {
      ...existing,
      progress: nextProgress,
      totalDistanceKm:
        existing.totalDistanceKm > 0 ? existing.totalDistanceKm : Math.max(1, fallbackDistanceKm),
      totalDurationMins:
        existing.totalDurationMins > 0
          ? existing.totalDurationMins
          : Math.max(10, fallbackDurationMins),
      updatedAt: now,
    };
    writeStore({ ...store, [bookingId]: updated });
    return updated;
  }

  return existing;
}

export function saveTrackingState(state: TripTrackingState): void {
  const store = readStore();
  writeStore({
    ...store,
    [state.bookingId]: {
      ...state,
      progress: Math.min(1, Math.max(0, state.progress)),
      updatedAt: Date.now(),
    },
  });
}

export function resetTrackingState(bookingId: string): void {
  const store = readStore();
  if (!(bookingId in store)) return;
  const next = { ...store };
  delete next[bookingId];
  writeStore(next);
}

export function parseDurationToMinutes(durationLabel: string, fallbackKm = 100): number {
  const hrsMatch = durationLabel.match(/(\d+)\s*hr/i);
  const minsMatch = durationLabel.match(/(\d+)\s*min/i);
  const hrs = hrsMatch ? Number(hrsMatch[1]) : 0;
  const mins = minsMatch ? Number(minsMatch[1]) : 0;
  const total = hrs * 60 + mins;
  if (total > 0) return total;
  return Math.max(20, Math.round((fallbackKm / 55) * 60));
}

export function formatRemainingDuration(remainingMins: number): string {
  const clamped = Math.max(0, Math.round(remainingMins));
  if (clamped === 0) return 'Arrived';
  if (clamped < 60) return `${clamped} mins`;
  const hrs = Math.floor(clamped / 60);
  const mins = clamped % 60;
  return mins === 0 ? `${hrs} hr${hrs === 1 ? '' : 's'}` : `${hrs}h ${mins}m`;
}

// Haversine great-circle distance between two LatLng literals (in meters)
export function haversineMeters(
  a: google.maps.LatLngLiteral,
  b: google.maps.LatLngLiteral
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function computeBearingDegrees(
  from: google.maps.LatLngLiteral,
  to: google.maps.LatLngLiteral
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export interface InterpolatedPosition {
  position: google.maps.LatLngLiteral;
  heading: number;
  segmentIndex: number;
  coveredPath: google.maps.LatLngLiteral[];
}

export function buildCumulativeDistances(path: google.maps.LatLngLiteral[]): number[] {
  const cum: number[] = [0];
  for (let i = 1; i < path.length; i += 1) {
    cum.push(cum[i - 1] + haversineMeters(path[i - 1], path[i]));
  }
  return cum;
}

export function interpolateAlongPath(
  path: google.maps.LatLngLiteral[],
  cumulativeMeters: number[],
  progress: number
): InterpolatedPosition {
  if (path.length === 0) {
    return {
      position: { lat: 13.0827, lng: 80.2707 },
      heading: 0,
      segmentIndex: 0,
      coveredPath: [],
    };
  }
  if (path.length === 1) {
    return {
      position: path[0],
      heading: 0,
      segmentIndex: 0,
      coveredPath: [path[0]],
    };
  }

  const clamped = Math.min(1, Math.max(0, progress));
  const totalMeters = cumulativeMeters[cumulativeMeters.length - 1] || 1;
  const targetMeters = clamped * totalMeters;

  if (clamped <= 0) {
    return {
      position: path[0],
      heading: computeBearingDegrees(path[0], path[1]),
      segmentIndex: 0,
      coveredPath: [path[0]],
    };
  }
  if (clamped >= 1) {
    return {
      position: path[path.length - 1],
      heading: computeBearingDegrees(path[path.length - 2], path[path.length - 1]),
      segmentIndex: path.length - 1,
      coveredPath: path,
    };
  }

  let low = 0;
  let high = cumulativeMeters.length - 1;
  while (low < high - 1) {
    const mid = (low + high) >> 1;
    if (cumulativeMeters[mid] <= targetMeters) {
      low = mid;
    } else {
      high = mid;
    }
  }

  const segStart = path[low];
  const segEnd = path[low + 1];
  const segStartDist = cumulativeMeters[low];
  const segLen = cumulativeMeters[low + 1] - segStartDist || 1;
  const t = Math.min(1, Math.max(0, (targetMeters - segStartDist) / segLen));

  const position: google.maps.LatLngLiteral = {
    lat: segStart.lat + (segEnd.lat - segStart.lat) * t,
    lng: segStart.lng + (segEnd.lng - segStart.lng) * t,
  };
  const heading = computeBearingDegrees(segStart, segEnd);
  const coveredPath = [...path.slice(0, low + 1), position];

  return { position, heading, segmentIndex: low, coveredPath };
}
