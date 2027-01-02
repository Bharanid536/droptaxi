import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeftRight,
  Award,
  Building2,
  Calendar,
  Clock,
  Headphones,
  Info,
  MapPin,
  Moon,
  Navigation,
  Plane,
  Repeat,
  Route,
  Search,
  ShieldCheck,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import {
  AIRPORT_TERMINALS,
  CITIES,
  FLEET,
  LOCAL_PACKAGES,
  TRAVEL_IMAGES,
} from '../data/travelData';
import {
  calculateFareBreakdown,
  calculateTotalDays,
  estimateRouteMetrics,
  formatINR,
} from '../services/fareEngine';
import type {
  BookingDraft,
  BookingRecord,
  TripStatus,
  TripType,
} from '../types/travel';
import { InlineCabResults } from './InlineCabResults';
import { PickupTimePicker } from './PickupTimePicker';

export interface HeroPrefillSignal {
  version: number;
  pickup?: string;
  drop?: string;
  tripType?: TripType;
  preselectedVehicleId?: string;
  autoSearch?: boolean;
}

interface HeroBookingProps {
  activeTab: TripType;
  detectedCity?: string | null;
  prefillSignal: HeroPrefillSignal | null;
  authUser: User | null;
  hasGmailToken: boolean;
  isSigningIn: boolean;
  onGoogleSignIn: () => Promise<{ user: User; accessToken: string } | null>;
  onTabChange: (tab: TripType) => void;
  onBookingConfirmed: (booking: BookingRecord) => void;
  onBookingUpdated: (booking: BookingRecord) => void;
  onStatusChange: (bookingId: string, status: TripStatus) => void;
  onTrackTrip?: (bookingId: string) => void;
}

const TRIP_TABS: { id: TripType; label: string; note: string; icon: typeof Route }[] = [
  {
    id: 'one-way',
    label: 'One Way',
    note: 'Zero return fare on one-way intercity drops',
    icon: Navigation,
  },
  {
    id: 'round-trip',
    label: 'Round Trip',
    note: 'Lower per-km rate with daily driver batta',
    icon: Repeat,
  },
  {
    id: 'airport',
    label: 'Airport',
    note: 'Terminal pickups & drops with optional flight tracking',
    icon: Plane,
  },
  {
    id: 'local',
    label: 'Local',
    note: 'Hourly city rentals with chauffeur on standby',
    icon: Building2,
  },
];

const STATS: {
  value: string;
  target?: number;
  suffix?: string;
  label: string;
  icon: typeof Users;
}[] = [
  { value: '10,000+', target: 10000, suffix: '+', label: 'Happy Customers', icon: Users },
  { value: '500+', target: 500, suffix: '+', label: 'Professional Drivers', icon: Award },
  { value: '100+', target: 100, suffix: '+', label: 'Travel Routes', icon: Route },
  { value: '24/7', label: 'Customer Support', icon: Headphones },
];

function AnimatedStatValue({
  value,
  target,
  suffix = '',
  active,
  delayMs = 0,
}: {
  value: string;
  target?: number;
  suffix?: string;
  active: boolean;
  delayMs?: number;
}) {
  const [display, setDisplay] = useState(
    value === '24/7' ? '0/0' : `0${suffix}`
  );

  useEffect(() => {
    if (!active) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDisplay(value);
      return;
    }

    let rafId = 0;
    const timeoutId = window.setTimeout(() => {
      const duration = 1350;
      const start = performance.now();

      const frame = (now: number) => {
        const elapsed = now - start;
        const t = Math.min(1, elapsed / duration);
        const eased = 1 - (1 - t) ** 3;

        if (value === '24/7') {
          const hrs = Math.round(eased * 24);
          const days = Math.round(eased * 7);
          setDisplay(`${hrs}/${days}`);
        } else if (target) {
          const current = Math.round(eased * target);
          setDisplay(`${current.toLocaleString('en-IN')}${suffix}`);
        }

        if (t < 1) {
          rafId = requestAnimationFrame(frame);
        } else {
          setDisplay(value);
        }
      };

      rafId = requestAnimationFrame(frame);
    }, delayMs);

    return () => {
      window.clearTimeout(timeoutId);
      cancelAnimationFrame(rafId);
    };
  }, [value, target, suffix, active, delayMs]);

  return <>{display}</>;
}

export function HeroBooking({
  activeTab,
  detectedCity,
  prefillSignal,
  authUser,
  hasGmailToken,
  isSigningIn,
  onGoogleSignIn,
  onTabChange,
  onBookingConfirmed,
  onBookingUpdated,
  onStatusChange,
  onTrackTrip,
}: HeroBookingProps) {
  const [pickup, setPickup] = useState('Chennai');
  const [drop, setDrop] = useState('Bangalore');
  const hasUserChangedPickupRef = useRef(false);
  const appliedDetectedCityRef = useRef<string | null>(null);
  const [airportDirection, setAirportDirection] = useState<'to-airport' | 'from-airport'>('from-airport');
  const [terminalId, setTerminalId] = useState(AIRPORT_TERMINALS[0].id);
  const [flightNumber, setFlightNumber] = useState('');
  const [localPackageId, setLocalPackageId] = useState('8-80');
  const [pickupDate, setPickupDate] = useState('2026-12-26');
  const [returnDate, setReturnDate] = useState('2026-12-28');
  const [pickupTime, setPickupTime] = useState('09:00 AM');
  const [formError, setFormError] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [statsVisible, setStatsVisible] = useState(false);
  const statsContainerRef = useMemo(() => ({ current: null as HTMLDivElement | null }), []);

  useEffect(() => {
    const node = statsContainerRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      setStatsVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setStatsVisible(true);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.25 }
    );
    observer.observe(node);
    const fallback = window.setTimeout(() => setStatsVisible(true), 1200);
    return () => {
      observer.disconnect();
      window.clearTimeout(fallback);
    };
  }, [statsContainerRef]);

  // Inline results state inside the same booking card container
  const [resultsOpen, setResultsOpen] = useState(false);
  const [isSearchingInline, setIsSearchingInline] = useState(false);
  const [searchVersion, setSearchVersion] = useState(0);
  const [preferredVehicleId, setPreferredVehicleId] = useState<string | undefined>(undefined);

  const triggerInlineSearch = (vehicleId?: string) => {
    setFormError('');
    if (vehicleId) {
      setPreferredVehicleId(vehicleId);
    }
    setResultsOpen(true);
    setIsSearchingInline(true);
    setSearchVersion((v) => v + 1);
    window.setTimeout(() => {
      document
        .getElementById('inline-cab-results')
        ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
  };

  // Clear simulated loading skeleton shortly after each search trigger
  useEffect(() => {
    if (!isSearchingInline) return;
    const timer = window.setTimeout(() => {
      setIsSearchingInline(false);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [isSearchingInline, searchVersion]);

  // Apply browser-detected pickup city once on initial load if the user hasn't picked one manually
  useEffect(() => {
    if (!detectedCity) return;
    if (appliedDetectedCityRef.current === detectedCity) return;
    if (hasUserChangedPickupRef.current) return;
    appliedDetectedCityRef.current = detectedCity;
    setPickup(detectedCity);
    setDrop((currentDrop) =>
      currentDrop.toLowerCase() === detectedCity.toLowerCase()
        ? detectedCity.toLowerCase() === 'chennai'
          ? 'Bangalore'
          : 'Chennai'
        : currentDrop
    );
  }, [detectedCity]);

  // Sync widget inputs whenever user clicks "Book Now" on a Route, Popular Place, or Fleet card
  useEffect(() => {
    if (!prefillSignal) return;
    setFormError('');
    if (prefillSignal.pickup) {
      hasUserChangedPickupRef.current = true;
      setPickup(prefillSignal.pickup);
    }
    if (prefillSignal.drop) setDrop(prefillSignal.drop);
    if (prefillSignal.preselectedVehicleId) {
      setPreferredVehicleId(prefillSignal.preselectedVehicleId);
    }
    if (prefillSignal.autoSearch) {
      setResultsOpen(true);
      setIsSearchingInline(true);
      setSearchVersion((v) => v + 1);
      window.setTimeout(() => {
        document
          .getElementById('inline-cab-results')
          ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 160);
    }
  }, [prefillSignal]);

  const pickupCityOptions = useMemo(
    () => (CITIES.includes(pickup) ? CITIES : [pickup, ...CITIES]),
    [pickup]
  );
  const dropCityOptions = useMemo(
    () => (CITIES.includes(drop) ? CITIES : [drop, ...CITIES]),
    [drop]
  );

  const selectedTerminal =
    AIRPORT_TERMINALS.find((t) => t.id === terminalId) ?? AIRPORT_TERMINALS[0];
  const selectedLocalPkg =
    LOCAL_PACKAGES.find((p) => p.id === localPackageId) ?? LOCAL_PACKAGES[1];
  const currentTabMeta = TRIP_TABS.find((t) => t.id === activeTab) ?? TRIP_TABS[0];

  const resolvedPickup =
    activeTab === 'airport' && airportDirection === 'from-airport'
      ? selectedTerminal.label
      : pickup.trim();
  const resolvedDrop =
    activeTab === 'local'
      ? selectedLocalPkg.label
      : activeTab === 'airport' && airportDirection === 'to-airport'
        ? selectedTerminal.label
        : drop.trim();

  const isSameCity =
    (activeTab === 'one-way' || activeTab === 'round-trip') &&
    resolvedPickup.toLowerCase() === resolvedDrop.toLowerCase();

  // Live fare preview across AC Sedan as baseline estimate
  const livePreview = useMemo(() => {
    const metrics = estimateRouteMetrics(resolvedPickup, resolvedDrop, activeTab, localPackageId);
    const totalDays =
      activeTab === 'round-trip' ? calculateTotalDays(pickupDate, returnDate) : 1;

    const previewDraft = {
      tripType: activeTab,
      pickup: resolvedPickup,
      drop: resolvedDrop,
      pickupDate,
      returnDate: activeTab === 'round-trip' ? returnDate : undefined,
      pickupTime,
      distanceKm: metrics.distanceKm,
      oneWayDistanceKm: metrics.oneWayDistanceKm,
      localPackageId,
      localPackage: selectedLocalPkg.label,
    };

    const sedanFare = calculateFareBreakdown(previewDraft, FLEET[0]);

    return {
      metrics,
      totalDays,
      sedanFare,
    };
  }, [
    resolvedPickup,
    resolvedDrop,
    activeTab,
    localPackageId,
    pickupDate,
    returnDate,
    pickupTime,
    selectedLocalPkg.label,
  ]);

  const handleSwapCities = () => {
    setFormError('');
    hasUserChangedPickupRef.current = true;
    setPickup(drop);
    setDrop(pickup);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!resolvedPickup) {
      setFormError('Please select a pickup location.');
      return;
    }

    if (activeTab !== 'local' && !resolvedDrop) {
      setFormError('Please select a drop location.');
      return;
    }

    if (isSameCity) {
      setFormError('Pickup and drop cities must be different.');
      return;
    }

    if (activeTab === 'round-trip' && returnDate < pickupDate) {
      setFormError('Return date cannot be earlier than pickup date.');
      return;
    }

    triggerInlineSearch();
  };

  const liveDraft: BookingDraft = useMemo(
    () => ({
      tripType: activeTab,
      pickup: resolvedPickup,
      drop: resolvedDrop,
      pickupDate,
      returnDate: activeTab === 'round-trip' ? returnDate : undefined,
      pickupTime,
      airportDirection: activeTab === 'airport' ? airportDirection : undefined,
      airportCode: activeTab === 'airport' ? selectedTerminal.code : undefined,
      flightNumber: activeTab === 'airport' ? flightNumber.trim() || undefined : undefined,
      localPackageId: activeTab === 'local' ? selectedLocalPkg.id : undefined,
      localPackage: activeTab === 'local' ? selectedLocalPkg.label : undefined,
      distanceKm: livePreview.sedanFare.distanceKm,
      oneWayDistanceKm: livePreview.metrics.oneWayDistanceKm,
      duration: livePreview.metrics.duration,
      totalDays: livePreview.totalDays,
      baseFare: livePreview.sedanFare.baseFare,
    }),
    [
      activeTab,
      resolvedPickup,
      resolvedDrop,
      pickupDate,
      returnDate,
      pickupTime,
      airportDirection,
      selectedTerminal.code,
      flightNumber,
      selectedLocalPkg.id,
      selectedLocalPkg.label,
      livePreview,
    ]
  );

  return (
    <section id="home" className="relative bg-[#f4f6f9]">
      {/* Dark navy highway hero field */}
      <div className="hero-highway-bg relative overflow-hidden pb-28 pt-28 sm:pb-32 sm:pt-32 lg:pt-36">
        {!heroImgFailed && (
          <img
            src={TRAVEL_IMAGES.heroHighway}
            alt="Executive white sedan taxi driving along an expressway at dusk"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="animate-hero-drift pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-55"
          />
        )}
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#070e1d]/95 via-[#0b1428]/78 to-[#0b1428]/35"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070e1d]/90 via-transparent to-[#070e1d]/45"
          aria-hidden="true"
        />
        {/* Subtle animated ambient golden aura & expressway light streaks */}
        <div
          aria-hidden="true"
          className="animate-ambient-pulse pointer-events-none absolute -top-24 right-[8%] h-80 w-80 rounded-full bg-[#facc15]/10 blur-3xl"
        />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <span
            className="highway-streak top-[22%] w-40 opacity-60"
            style={{ '--streak-duration': '6.5s', '--streak-delay': '0s' } as CSSProperties}
          />
          <span
            className="highway-streak highway-streak-cool top-[38%] w-56 opacity-45"
            style={{ '--streak-duration': '8.5s', '--streak-delay': '2.1s' } as CSSProperties}
          />
          <span
            className="highway-streak top-[62%] w-36 opacity-50"
            style={{ '--streak-duration': '7.4s', '--streak-delay': '3.8s' } as CSSProperties}
          />
        </div>

        <div className="relative mx-auto max-w-[1680px] px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-16">
          <div className="max-w-2xl">
            <p className="animate-fade-up inline-flex items-center gap-2 text-[11px] font-bold tracking-[0.14em] text-[#facc15] uppercase">
              <span>Intercity</span>
              <span aria-hidden="true">·</span>
              <span>Airport</span>
              <span aria-hidden="true">·</span>
              <span>Outstation Cabs</span>
            </p>

            <h1 className="animate-fade-up-delay-1 font-display mt-4 text-[clamp(2.25rem,4.6vw,3.65rem)] font-extrabold leading-[1.08] tracking-[-0.025em] text-white [text-wrap:balance]">
              Your Journey, <span className="text-[#facc15]">Our Priority.</span>
            </h1>

            <p className="animate-fade-up-delay-2 mt-4 max-w-xl text-[15.5px] leading-relaxed text-slate-200 sm:text-[16.5px]">
              Book reliable and affordable taxis for one-way trips, round trips, airport
              transfers, and outstation travel. Travel comfortably, safely, and stress-free.
            </p>

            <div className="animate-fade-up-delay-2 mt-6 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-[13px] font-medium text-slate-100">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#facc15]" aria-hidden="true" />
                <span>Verified Drivers</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Wallet className="h-4 w-4 text-[#facc15]" aria-hidden="true" />
                <span>No Hidden Charges</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-[#facc15]" aria-hidden="true" />
                <span>24/7 Support</span>
              </span>
            </div>
          </div>

          {/* Floating Dynamic 4-Tab Booking Card matching reference */}
          <div className="animate-fade-up-delay-3 mt-9 rounded-3xl border border-slate-200/90 bg-white p-5 shadow-[0_20px_50px_-15px_rgba(7,13,27,0.45)] sm:p-6">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div
                className="inline-flex flex-wrap items-center gap-1 rounded-2xl bg-slate-100/90 p-1"
                role="tablist"
                aria-label="Trip type"
              >
                {TRIP_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => {
                        setFormError('');
                        onTabChange(tab.id);
                      }}
                      className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-[13.5px] font-semibold whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b1428] ${
                        isActive
                          ? 'bg-[#0b1428] text-white shadow-sm'
                          : 'text-slate-600 hover:bg-white/70 hover:text-[#0b1428]'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 ${isActive ? 'text-[#facc15]' : 'text-slate-400'}`}
                        aria-hidden="true"
                      />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <p className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-slate-500">
                <Zap className="h-3.5 w-3.5 text-[#eab308] shrink-0" aria-hidden="true" />
                <span>{currentTabMeta.note}</span>
              </p>
            </div>

            <form onSubmit={handleSubmit} className="mt-5" noValidate>
              {/* Airport direction + optional flight number */}
              {activeTab === 'airport' && (
                <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAirportDirection('from-airport')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        airportDirection === 'from-airport'
                          ? 'bg-[#0b1428] text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Pickup from Airport
                    </button>
                    <button
                      type="button"
                      onClick={() => setAirportDirection('to-airport')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        airportDirection === 'to-airport'
                          ? 'bg-[#0b1428] text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Drop to Airport
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="booking-flight"
                      className="text-[11px] font-bold tracking-[0.06em] text-slate-500 uppercase whitespace-nowrap"
                    >
                      Flight No (optional)
                    </label>
                    <input
                      id="booking-flight"
                      type="text"
                      value={flightNumber}
                      onChange={(e) => setFlightNumber(e.target.value.toUpperCase())}
                      placeholder="e.g. 6E 534"
                      className="h-8 w-28 rounded-lg border border-slate-200 bg-white px-2.5 text-[12.5px] font-semibold text-[#0b1428] placeholder:text-slate-400 focus:border-[#0b1428] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Single aligned horizontal booking row matching screenshot */}
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,2.2fr)_minmax(150px,0.88fr)_minmax(235px,1.25fr)_auto] lg:items-end">
                {/* Pickup + overlapping Swap + Drop pair */}
                <div className="relative grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-2">
                  {/* Pickup field */}
                  <div className="min-w-0">
                    <label
                      htmlFor="booking-pickup"
                      className="mb-1.5 block text-[10.5px] font-bold tracking-[0.08em] text-slate-500 uppercase"
                    >
                      {activeTab === 'airport' && airportDirection === 'from-airport'
                        ? 'Airport / Terminal'
                        : 'Pickup Location'}
                    </label>
                    <div className="relative flex items-center">
                      <MapPin
                        className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
                        aria-hidden="true"
                      />
                      {activeTab === 'airport' && airportDirection === 'from-airport' ? (
                        <select
                          id="booking-pickup"
                          value={terminalId}
                          onChange={(e) => setTerminalId(e.target.value)}
                          className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-[13px] font-medium text-[#0b1428] focus:border-[#0b1428] focus:outline-none"
                        >
                          {AIRPORT_TERMINALS.map((ap) => (
                            <option key={ap.id} value={ap.id}>
                              {ap.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <select
                          id="booking-pickup"
                          value={pickup}
                          onChange={(e) => {
                            setFormError('');
                            hasUserChangedPickupRef.current = true;
                            setPickup(e.target.value);
                          }}
                          className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-4 text-[13.5px] font-medium text-[#0b1428] focus:border-[#0b1428] focus:outline-none"
                        >
                          {pickupCityOptions.map((city) => (
                            <option key={city} value={city}>
                              {city}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>

                  {/* Overlapping circular Swap button centered between Pickup & Drop */}
                  {(activeTab === 'one-way' || activeTab === 'round-trip') && (
                    <button
                      type="button"
                      onClick={handleSwapCities}
                      aria-label="Swap pickup and drop locations"
                      title="Swap Pickup / Drop"
                      className="hidden sm:inline-flex absolute left-1/2 bottom-2 z-10 h-8 w-8 -translate-x-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-xs transition-all duration-150 hover:border-[#eab308] hover:bg-[#fef9c3] hover:text-[#0b1428] active:rotate-180 cursor-pointer"
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {/* Drop / Package / Terminal field */}
                  <div className="min-w-0">
                    <label
                      htmlFor="booking-drop"
                      className="mb-1.5 block text-[10.5px] font-bold tracking-[0.08em] text-slate-500 uppercase"
                    >
                      {activeTab === 'local'
                        ? 'Hourly Package'
                        : activeTab === 'airport' && airportDirection === 'to-airport'
                          ? 'Airport / Terminal'
                          : 'Drop Location'}
                    </label>
                    <div className="relative flex items-center">
                      <Navigation
                        className={`pointer-events-none absolute left-3 h-4 w-4 text-slate-400 ${
                          activeTab === 'one-way' || activeTab === 'round-trip'
                            ? 'sm:left-5'
                            : ''
                        }`}
                        aria-hidden="true"
                      />
                      {activeTab === 'local' ? (
                        <select
                          id="booking-drop"
                          value={localPackageId}
                          onChange={(e) => setLocalPackageId(e.target.value)}
                          className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-[13.5px] font-medium text-[#0b1428] focus:border-[#0b1428] focus:outline-none"
                        >
                          {LOCAL_PACKAGES.map((pkg) => (
                            <option key={pkg.id} value={pkg.id}>
                              {pkg.label}
                            </option>
                          ))}
                        </select>
                      ) : activeTab === 'airport' && airportDirection === 'to-airport' ? (
                        <select
                          id="booking-drop"
                          value={terminalId}
                          onChange={(e) => setTerminalId(e.target.value)}
                          className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-[13px] font-medium text-[#0b1428] focus:border-[#0b1428] focus:outline-none"
                        >
                          {AIRPORT_TERMINALS.map((ap) => (
                            <option key={ap.id} value={ap.id}>
                              {ap.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <select
                          id="booking-drop"
                          value={drop}
                          onChange={(e) => {
                            setFormError('');
                            setDrop(e.target.value);
                          }}
                          className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-[13.5px] font-medium text-[#0b1428] sm:pl-11 focus:border-[#0b1428] focus:outline-none"
                        >
                          {dropCityOptions.map((city) => (
                            <option key={city} value={city}>
                              {city}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>
                </div>

                {/* Pickup Date */}
                <div className="min-w-0">
                  <label
                    htmlFor="booking-date"
                    className="mb-1.5 block text-[10.5px] font-bold tracking-[0.08em] text-slate-500 uppercase"
                  >
                    Pickup Date
                  </label>
                  <div className="relative flex items-center">
                    <Calendar
                      className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="booking-date"
                      type="date"
                      value={pickupDate}
                      onChange={(e) => {
                        setFormError('');
                        setPickupDate(e.target.value);
                        if (returnDate < e.target.value) {
                          setReturnDate(e.target.value);
                        }
                      }}
                      className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-2.5 text-[13px] font-medium text-[#0b1428] tabular-nums focus:border-[#0b1428] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Distinct 3-Part PICKUP TIME controls flush in the exact same row */}
                <PickupTimePicker
                  idPrefix="hero-pickup-time"
                  value={pickupTime}
                  onChange={setPickupTime}
                  label="Pickup Time"
                  inlineRow
                />

                {/* Search Cabs button aligned flush right */}
                <button
                  type="submit"
                  className="btn-gold-sheen inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#facc15] px-6 text-[14px] font-bold text-[#0b1428] shadow-[0_6px_18px_-8px_rgba(234,179,8,0.8)] whitespace-nowrap shrink-0 transition-all duration-150 hover:bg-[#eab308] hover:shadow-[0_10px_24px_-10px_rgba(234,179,8,0.95)] active:scale-97 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b1428]"
                >
                  <Search className="h-4 w-4" aria-hidden="true" />
                  <span>Search Cabs</span>
                </button>
              </div>

              {/* Mobile swap button & Round Trip Return Date row */}
              {(activeTab === 'round-trip' ||
                activeTab === 'one-way') && (
                <div
                  className={`mt-3 flex flex-wrap items-center gap-3 ${
                    activeTab === 'round-trip' ? '' : 'sm:hidden'
                  }`}
                >
                  <button
                    type="button"
                    onClick={handleSwapCities}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 sm:hidden cursor-pointer"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Swap Pickup / Drop</span>
                  </button>

                  {activeTab === 'round-trip' && (
                    <div className="flex flex-wrap items-center gap-3">
                      <label
                        htmlFor="booking-return-date"
                        className="text-[11px] font-bold tracking-[0.08em] text-slate-500 uppercase"
                      >
                        Return Date
                      </label>
                      <div className="relative flex items-center">
                        <Calendar
                          className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
                          aria-hidden="true"
                        />
                        <input
                          id="booking-return-date"
                          type="date"
                          value={returnDate}
                          min={pickupDate}
                          onChange={(e) => {
                            setFormError('');
                            setReturnDate(e.target.value);
                          }}
                          className="h-10 rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-[13px] font-medium text-[#0b1428] tabular-nums focus:border-[#0b1428] focus:outline-none"
                        />
                      </div>
                      <span className="text-[12.5px] font-semibold text-slate-600 tabular-nums">
                        {livePreview.totalDays}{' '}
                        {livePreview.totalDays === 1 ? 'Day' : 'Days'} total
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Live Fare Breakdown Preview Strip */}
              {!isSameCity && (
                <div className="mt-4 flex flex-col gap-2 rounded-xl border border-slate-100 bg-slate-50/90 px-4 py-2.5 text-[12.5px] text-slate-600 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                    <span className="font-bold text-[#0b1428]">
                      Pickup: {pickupTime}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="font-semibold text-[#0b1428]">
                      Est. {livePreview.sedanFare.distanceKm} km
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span>{livePreview.metrics.duration}</span>
                    {activeTab === 'round-trip' && (
                      <>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="font-semibold text-[#0b1428]">
                          {livePreview.totalDays}{' '}
                          {livePreview.totalDays === 1 ? 'Day' : 'Days'} (Batta{' '}
                          {formatINR(livePreview.sedanFare.driverBatta)})
                        </span>
                      </>
                    )}
                    {livePreview.sedanFare.isNightPickup && (
                      <>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                          <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                          Night charge +{formatINR(livePreview.sedanFare.nightCharge)}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="inline-flex items-center gap-1 text-[12px] text-slate-500">
                      <Info className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      <span>Tolls/permits at actuals</span>
                    </span>
                    <span className="font-display text-[14.5px] font-extrabold text-[#0b1428] tabular-nums">
                      AC Sedan from {formatINR(livePreview.sedanFare.totalFare)}
                    </span>
                  </div>
                </div>
              )}

              {(formError || isSameCity) && (
                <p role="alert" className="mt-3 text-[13px] font-medium text-red-600">
                  {formError || 'Pickup and drop cities must be different.'}
                </p>
              )}
            </form>

            {/* Inline Cab Results rendered directly beneath the active booking widget in the same container */}
            {resultsOpen && !isSameCity && (
              <InlineCabResults
                draft={liveDraft}
                isSearching={isSearchingInline}
                searchVersion={searchVersion}
                preselectedVehicleId={preferredVehicleId}
                authUser={authUser}
                hasGmailToken={hasGmailToken}
                isSigningIn={isSigningIn}
                onGoogleSignIn={onGoogleSignIn}
                onClose={() => setResultsOpen(false)}
                onBookingConfirmed={onBookingConfirmed}
                onBookingUpdated={onBookingUpdated}
                onStatusChange={onStatusChange}
                onOpenTracker={onTrackTrip}
              />
            )}
          </div>
        </div>
      </div>

      {/* Floating 4-column Stats Strip overlapping bottom of hero */}
      <div
        ref={(el) => {
          statsContainerRef.current = el;
        }}
        className="animate-fade-up-delay-3 relative z-10 mx-auto -mt-14 max-w-[1680px] px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-16"
      >
        <div className="stats-strip-sweep grid grid-cols-2 gap-y-6 rounded-2xl border border-slate-200/80 bg-white px-5 py-6 shadow-[0_14px_38px_-18px_rgba(11,20,40,0.18)] lg:grid-cols-4 lg:divide-x lg:divide-slate-100 lg:px-4">
          {STATS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                style={{ transitionDelay: `${idx * 90}ms` }}
                className={`group relative flex items-center gap-3.5 px-2 transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 sm:px-4 lg:justify-center ${
                  statsVisible
                    ? 'translate-y-0 opacity-100'
                    : 'translate-y-3 opacity-0'
                }`}
              >
                <span
                  className="stats-icon-halo animate-float-gentle flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#fef9c3] text-[#0b1428] transition-all duration-200 group-hover:scale-110 group-hover:-rotate-3 group-hover:bg-[#facc15] group-hover:shadow-md"
                  style={
                    {
                      animationDelay: `${idx * 350}ms`,
                      '--halo-delay': `${idx * 0.65}s`,
                    } as CSSProperties
                  }
                >
                  <Icon className="h-5 w-5 transition-transform duration-200 group-hover:scale-110" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="font-display text-xl font-extrabold leading-tight tracking-tight text-[#0b1428] tabular-nums sm:text-[22px]">
                    <AnimatedStatValue
                      value={item.value}
                      target={item.target}
                      suffix={item.suffix}
                      active={statsVisible}
                      delayMs={idx * 120}
                    />
                  </div>
                  <div className="mt-0.5 text-[12.5px] font-medium text-slate-500 transition-colors duration-200 group-hover:text-[#0b1428]">
                    {item.label}
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-2 left-1/2 h-[2px] w-0 -translate-x-1/2 rounded-full bg-[#eab308] transition-all duration-300 group-hover:w-16"
                />
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
