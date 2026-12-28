import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Briefcase,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  Info,
  MessageCircle,
  Moon,
  Navigation,
  Phone,
  Plane,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { CONTACT_INFO } from '../data/travelData';
import {
  buildBookingWhatsAppUrl,
  createBookingRecordSync,
  triggerWhatsAppNewTab,
} from '../services/api';
import {
  buildCabSearchOptions,
  formatINR,
  validateIndianPhone,
} from '../services/fareEngine';
import {
  TRIP_STATUS_STEPS,
  type BookingDraft,
  type BookingRecord,
  type TravellerEntry,
  type TripStatus,
} from '../types/travel';
import { TripStatusTracker } from './TripStatusTracker';

interface InlineCabResultsProps {
  draft: BookingDraft;
  isSearching: boolean;
  searchVersion: number;
  preselectedVehicleId?: string;
  onClose: () => void;
  onBookingConfirmed: (booking: BookingRecord) => void;
  onStatusChange: (bookingId: string, status: TripStatus) => void;
  onOpenTracker?: (bookingId: string) => void;
}

const TRIP_TYPE_LABELS: Record<BookingDraft['tripType'], string> = {
  'one-way': 'One-Way Drop',
  'round-trip': 'Round Trip',
  airport: 'Airport Transfer',
  local: 'Local Hourly Rental',
};

export function InlineCabResults({
  draft,
  isSearching,
  searchVersion,
  preselectedVehicleId,
  onClose,
  onBookingConfirmed,
  onStatusChange,
  onOpenTracker,
}: InlineCabResultsProps) {
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(
    preselectedVehicleId || 'sedan'
  );
  const [passengerCount, setPassengerCount] = useState<number>(1);
  const [travellers, setTravellers] = useState<TravellerEntry[]>([
    { name: '', age: '', phone: '' },
  ]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState<BookingRecord | null>(null);
  const [autoDispatchTriggered, setAutoDispatchTriggered] = useState(false);

  const cabOptions = useMemo(() => buildCabSearchOptions(draft), [draft]);

  // Reset confirmation view whenever user clicks "Search Cabs" again
  useEffect(() => {
    setConfirmedBooking(null);
    setAutoDispatchTriggered(false);
    setError('');
    if (
      preselectedVehicleId &&
      cabOptions.some((opt) => opt.vehicle.id === preselectedVehicleId)
    ) {
      setSelectedVehicleId(preselectedVehicleId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchVersion]);

  // Also sync when a specific fleet vehicle is explicitly clicked
  useEffect(() => {
    if (
      preselectedVehicleId &&
      cabOptions.some((opt) => opt.vehicle.id === preselectedVehicleId)
    ) {
      setSelectedVehicleId(preselectedVehicleId);
    }
  }, [preselectedVehicleId, cabOptions]);

  const selectedOption =
    cabOptions.find((opt) => opt.vehicle.id === selectedVehicleId) ?? cabOptions[0];
  const maxSeats = selectedOption?.vehicle.seats ?? 4;

  // Dynamically enforce certified vehicle seating capacity
  useEffect(() => {
    if (passengerCount > maxSeats) {
      setPassengerCount(maxSeats);
    }
  }, [maxSeats, passengerCount]);

  // Keep travellers array length synchronized with passengerCount while preserving entered values
  useEffect(() => {
    setTravellers((prev) => {
      if (prev.length === passengerCount) return prev;
      if (prev.length > passengerCount) return prev.slice(0, passengerCount);
      const additions = Array.from({ length: passengerCount - prev.length }, () => ({
        name: '',
        age: '',
        phone: '',
      }));
      return [...prev, ...additions];
    });
  }, [passengerCount]);

  if (!selectedOption) return null;

  const updateTraveller = (
    index: number,
    field: keyof TravellerEntry,
    value: string
  ) => {
    setError('');
    setTravellers((prev) =>
      prev.map((entry, idx) => (idx === index ? { ...entry, [field]: value } : entry))
    );
  };

  const handleConfirmCab = (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const primary = travellers[0] ?? { name: '', age: '', phone: '' };
    const primaryName = (primary.name ?? '').trim();
    const primaryAge = (primary.age ?? '').trim();
    const primaryPhoneRaw = (primary.phone ?? '').trim();

    if (primaryName.length < 2) {
      setError('Please enter Passenger 1 full name.');
      return;
    }

    if (primaryAge) {
      const ageNum = Number(primaryAge);
      if (!Number.isInteger(ageNum) || ageNum < 1 || ageNum > 120) {
        setError('Please enter a valid age (1–120) for Passenger 1.');
        return;
      }
    }

    const phoneCheck = validateIndianPhone(primaryPhoneRaw);
    if (!phoneCheck.valid) {
      setError(
        'Enter a valid 10-digit Indian mobile number for Passenger 1 (e.g. +91 98400 12345).'
      );
      return;
    }

    const normalizedTravellers: TravellerEntry[] = [];
    for (let i = 0; i < passengerCount; i += 1) {
      const item = travellers[i] ?? { name: '', age: '', phone: '' };
      const name = item.name.trim();
      const age = (item.age ?? '').trim();
      const rawPhone = (item.phone ?? '').trim();

      if (i > 0 && age) {
        const ageNum = Number(age);
        if (!Number.isInteger(ageNum) || ageNum < 1 || ageNum > 120) {
          setError(`Please enter a valid age (1–120) for Passenger ${i + 1}.`);
          return;
        }
      }

      let normalizedPhone = rawPhone;
      if (i === 0) {
        normalizedPhone = phoneCheck.normalized;
      } else if (rawPhone) {
        const secCheck = validateIndianPhone(rawPhone);
        if (!secCheck.valid) {
          setError(`Enter a valid 10-digit mobile number for Passenger ${i + 1}, or leave blank.`);
          return;
        }
        normalizedPhone = secCheck.normalized;
      }

      normalizedTravellers.push({
        name: i === 0 ? primaryName : name,
        age: age || undefined,
        phone: normalizedPhone || undefined,
      });
    }

    setIsSubmitting(true);
    try {
      // Save synchronously inside click gesture so new-tab WhatsApp dispatch isn't blocked
      const saved = createBookingRecordSync(
        draft,
        selectedOption.vehicle,
        selectedOption.fare,
        {
          name: primaryName,
          age: primaryAge || undefined,
          phone: phoneCheck.normalized,
          pickupAddress: draft.pickup,
        },
        passengerCount,
        normalizedTravellers
      );

      const whatsappUrl = buildBookingWhatsAppUrl(saved);
      const launched = triggerWhatsAppNewTab(whatsappUrl);
      setAutoDispatchTriggered(launched);

      onBookingConfirmed(saved);
      setConfirmedBooking(saved);
      setTravellers(
        Array.from({ length: passengerCount }, () => ({ name: '', age: '', phone: '' }))
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAdvanceStatus = () => {
    if (!confirmedBooking || confirmedBooking.status === 'Cancelled') return;
    const idx = TRIP_STATUS_STEPS.indexOf(confirmedBooking.status);
    if (idx < 0 || idx >= TRIP_STATUS_STEPS.length - 1) return;
    const nextStatus = TRIP_STATUS_STEPS[idx + 1];
    onStatusChange(confirmedBooking.id, nextStatus);
    setConfirmedBooking({
      ...confirmedBooking,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    });
  };

  const quickSeatOptions = [1, 2, 3, 4, 6, 7, 12];

  return (
    <div
      id="inline-cab-results"
      className="animate-fade-up mt-6 border-t border-slate-200 pt-6"
      aria-live="polite"
    >
      {/* Inline Results Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold tracking-[0.12em] text-[#b45309] uppercase">
            {confirmedBooking
              ? 'Booking Confirmed'
              : isSearching
                ? 'Searching Available Cabs'
                : 'Available Cabs & Live Fare Estimate'}
          </p>
          <h3 className="font-display mt-0.5 flex flex-wrap items-center gap-2 text-[17px] font-extrabold text-[#0b1428] sm:text-[18px]">
            <span>{draft.pickup}</span>
            <ArrowRight className="h-4 w-4 text-[#eab308] shrink-0" aria-hidden="true" />
            <span>{draft.tripType === 'local' ? draft.localPackage : draft.drop}</span>
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[12px] text-slate-500 tabular-nums">
            <span className="font-semibold text-slate-700">
              {TRIP_TYPE_LABELS[draft.tripType]}
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              {draft.pickupDate}
              {draft.returnDate ? ` → ${draft.returnDate}` : ''}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {draft.pickupTime}
            </span>
            <span>
              {selectedOption.fare.distanceKm} km · {draft.duration}
            </span>
            {draft.flightNumber && (
              <span className="inline-flex items-center gap-1 font-semibold text-[#0b1428]">
                <Plane className="h-3.5 w-3.5 text-[#b45309]" aria-hidden="true" />
                {draft.flightNumber}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Hide cab results"
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[12px] font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-[#0b1428] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Hide</span>
        </button>
      </div>

      {/* Loading Skeleton State */}
      {isSearching ? (
        <div
          className="mt-4 space-y-4"
          aria-busy="true"
          aria-label="Loading fare estimate and available cabs"
        >
          <div className="skeleton-shimmer h-20 rounded-2xl border border-slate-200/70" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="skeleton-shimmer h-28 rounded-xl border border-slate-200/70"
              />
            ))}
          </div>
          <div className="skeleton-shimmer h-36 rounded-2xl border border-slate-200/70" />
        </div>
      ) : confirmedBooking ? (
        /* Inline Confirmed Booking Card */
        <div className="animate-modal-pop mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/45 p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] font-bold tracking-[0.1em] text-emerald-700 uppercase">
                  Cab Confirmed &amp; Saved
                </p>
                <h4 className="font-display mt-0.5 text-xl font-extrabold text-[#0b1428] tabular-nums">
                  {confirmedBooking.id}
                </h4>
                <p className="mt-1 max-w-xl text-[13px] text-slate-600">
                  {autoDispatchTriggered
                    ? 'WhatsApp dispatch opened in a new tab with your full booking details ready to send. If it did not open, use the button below.'
                    : 'Your booking is saved to My Trips. Tap Confirm via WhatsApp below to send your dispatch message with one tap.'}
                </p>
              </div>
            </div>

            <div className="text-left sm:text-right">
              <div className="text-[10.5px] font-bold tracking-[0.08em] text-slate-500 uppercase">
                Estimated Total
              </div>
              <div className="font-display text-2xl font-extrabold text-[#0b1428] tabular-nums">
                {formatINR(confirmedBooking.fareBreakdown.totalFare)}
              </div>
              <div className="text-[12px] text-slate-600">
                {confirmedBooking.vehicle.name} · {confirmedBooking.passengerCount}{' '}
                {confirmedBooking.passengerCount === 1 ? 'Rider' : 'Riders'}
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-slate-200 bg-white px-4 py-3.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold tracking-[0.08em] text-slate-500 uppercase">
                Live Trip Status
              </span>
              {confirmedBooking.status !== 'Completed' &&
                confirmedBooking.status !== 'Cancelled' && (
                  <button
                    type="button"
                    onClick={handleAdvanceStatus}
                    className="text-[11.5px] font-bold text-[#b45309] hover:text-[#92400e] cursor-pointer"
                  >
                    Simulate next step
                  </button>
                )}
            </div>
            <TripStatusTracker status={confirmedBooking.status} />
          </div>

          {(confirmedBooking.status === 'Driver Assigned' ||
            confirmedBooking.status === 'On the Way') && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#0b1428]/15 bg-[#0b1428] px-4 py-3.5 text-white">
              <div className="flex items-center gap-3">
                <span className="relative flex h-3 w-3 shrink-0">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#facc15] opacity-75" />
                  <span className="relative inline-flex h-3 w-3 rounded-full bg-[#facc15]" />
                </span>
                <div>
                  <div className="text-[11px] font-bold tracking-[0.08em] text-[#facc15] uppercase">
                    Live GPS Tracking Active
                  </div>
                  <div className="text-[12.5px] text-slate-200">
                    Track your cab moving along the live route with ETA &amp; speed telemetry.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenTracker?.(confirmedBooking.id)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#facc15] px-4 text-[12.5px] font-bold text-[#0b1428] transition-colors hover:bg-[#eab308] cursor-pointer"
              >
                <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Open Live Map</span>
              </button>
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 text-[13px] sm:grid-cols-3">
            <div>
              <div className="text-[10.5px] font-bold text-slate-400 uppercase">
                Primary Contact
              </div>
              <div className="mt-0.5 font-semibold text-[#0b1428]">
                {confirmedBooking.passenger.name}
                {confirmedBooking.passenger.age
                  ? `, Age ${confirmedBooking.passenger.age}`
                  : ''}
              </div>
              <div className="text-[12px] text-slate-500 tabular-nums">
                {confirmedBooking.passenger.phone}
              </div>
              {confirmedBooking.passengers &&
                confirmedBooking.passengers.slice(1).some((p) => p.name) && (
                  <div className="mt-1 text-[11.5px] text-slate-500">
                    +{confirmedBooking.passengers
                      .slice(1)
                      .filter((p) => p.name)
                      .map((p) => (p.age ? `${p.name} (${p.age})` : p.name))
                      .join(', ')}
                  </div>
                )}
            </div>
            <div>
              <div className="text-[10.5px] font-bold text-slate-400 uppercase">Route &amp; Time</div>
              <div className="mt-0.5 font-semibold text-[#0b1428]">
                {confirmedBooking.pickup} → {confirmedBooking.drop}
              </div>
              <div className="text-[12px] text-slate-500 tabular-nums">
                {confirmedBooking.pickupDate} at {confirmedBooking.pickupTime}
              </div>
            </div>
            <div>
              <div className="text-[10.5px] font-bold text-slate-400 uppercase">Fare Breakdown</div>
              <div className="mt-0.5 font-semibold text-[#0b1428] tabular-nums">
                Base {formatINR(confirmedBooking.fareBreakdown.baseFare)}
                {confirmedBooking.fareBreakdown.driverBatta > 0
                  ? ` + Batta ${formatINR(confirmedBooking.fareBreakdown.driverBatta)}`
                  : ''}
                {confirmedBooking.fareBreakdown.nightCharge > 0
                  ? ` + Night ${formatINR(confirmedBooking.fareBreakdown.nightCharge)}`
                  : ''}
              </div>
              <div className="text-[11.5px] text-slate-500">
                Tolls &amp; permits at actuals
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <a
              href={buildBookingWhatsAppUrl(confirmedBooking)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#16a34a] px-5 text-[13.5px] font-bold text-white transition-colors hover:bg-[#15803d]"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>Confirm via WhatsApp</span>
            </a>
            <a
              href={CONTACT_INFO.phoneHref}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#facc15] px-4 text-[13px] font-bold text-[#0b1428] hover:bg-[#eab308] tabular-nums"
            >
              <Phone className="h-4 w-4" aria-hidden="true" />
              <span>Call Driver</span>
            </a>
            {confirmedBooking.status !== 'Completed' &&
              confirmedBooking.status !== 'Cancelled' && (
                <button
                  type="button"
                  onClick={() => {
                    onStatusChange(confirmedBooking.id, 'Cancelled');
                    setConfirmedBooking({
                      ...confirmedBooking,
                      status: 'Cancelled',
                      updatedAt: new Date().toISOString(),
                    });
                  }}
                  className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white px-4 text-[13px] font-bold text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Cancel Trip</span>
                </button>
              )}
            <button
              type="button"
              onClick={() => setConfirmedBooking(null)}
              className="inline-flex h-11 items-center justify-center rounded-xl bg-[#0b1428] px-5 text-[13.5px] font-semibold text-white hover:bg-[#13203d] cursor-pointer"
            >
              Book Another Ride
            </button>
          </div>
        </div>
      ) : (
        /* Live Fare Estimate + Vehicle Class Selection + Passenger Form */
        <div className="mt-4 space-y-5">
          {/* 1. Fare Estimate Card */}
          <div className="rounded-2xl border border-[#0b1428]/15 bg-[#0b1428] p-4 text-white sm:p-5">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold tracking-[0.12em] text-[#facc15] uppercase">
                    Live Fare Estimate
                  </span>
                  {selectedOption.fare.isNightPickup && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-400/20 px-2 py-0.5 text-[11px] font-semibold text-[#fde047]">
                      <Moon className="h-3 w-3" aria-hidden="true" />
                      Night Charge (+{formatINR(selectedOption.fare.nightCharge)})
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 tabular-nums">
                  <span className="font-display text-2xl font-extrabold text-white sm:text-[26px]">
                    {formatINR(selectedOption.fare.totalFare)}
                  </span>
                  <span className="text-[13px] font-medium text-slate-300">
                    {selectedOption.vehicle.name} ·{' '}
                    {selectedOption.fare.ratePerKm
                      ? `${formatINR(selectedOption.fare.ratePerKm)}/km`
                      : selectedOption.fare.distanceKm + ' km pkg'}
                  </span>
                </div>
                <p className="inline-flex items-center gap-1.5 text-[12px] text-slate-300">
                  <Info className="h-3.5 w-3.5 text-[#facc15] shrink-0" aria-hidden="true" />
                  <span>{selectedOption.fare.note}</span>
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-xl bg-white/8 px-4 py-3 text-[12px] tabular-nums sm:flex sm:flex-wrap sm:items-center sm:gap-5">
                <div>
                  <div className="text-[10.5px] font-semibold tracking-[0.06em] text-slate-400 uppercase">
                    Distance
                  </div>
                  <div className="mt-0.5 font-display text-[15px] font-bold text-white">
                    {selectedOption.fare.distanceKm} km
                  </div>
                </div>
                <div>
                  <div className="text-[10.5px] font-semibold tracking-[0.06em] text-slate-400 uppercase">
                    Base Fare
                  </div>
                  <div className="mt-0.5 font-display text-[15px] font-bold text-white">
                    {formatINR(selectedOption.fare.baseFare)}
                  </div>
                </div>
                {selectedOption.fare.driverBatta > 0 && (
                  <div>
                    <div className="text-[10.5px] font-semibold tracking-[0.06em] text-slate-400 uppercase">
                      Driver Batta
                    </div>
                    <div className="mt-0.5 font-display text-[15px] font-bold text-white">
                      {formatINR(selectedOption.fare.driverBatta)}
                    </div>
                  </div>
                )}
                <div>
                  <div className="text-[10.5px] font-semibold tracking-[0.06em] text-slate-400 uppercase">
                    Seating
                  </div>
                  <div className="mt-0.5 font-display text-[15px] font-bold text-[#facc15]">
                    Max {selectedOption.vehicle.seats}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 2. Vehicle Class Selection */}
          <div>
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-display text-[13.5px] font-bold text-[#0b1428]">
                1. Select Vehicle Class
              </h4>
              <span className="text-[12px] text-slate-500">
                All cabs are sanitized, AC &amp; chauffeur-driven
              </span>
            </div>

            <div
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
              role="radiogroup"
              aria-label="Vehicle class"
            >
              {cabOptions.map(({ vehicle, fare }, idx) => {
                const isSelected = vehicle.id === selectedOption.vehicle.id;
                return (
                  <button
                    key={vehicle.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setSelectedVehicleId(vehicle.id)}
                    style={{ animationDelay: `${idx * 55}ms` }}
                    className={`animate-card-in group flex h-full flex-col justify-between rounded-xl border p-3.5 text-left transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b1428] ${
                      isSelected
                        ? 'border-[#0b1428] bg-[#fefce8] shadow-md ring-1 ring-[#0b1428]/15'
                        : 'border-slate-200 bg-white hover:border-[#eab308] hover:bg-slate-50/70 hover:shadow-md'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                            isSelected
                              ? 'bg-[#0b1428] text-[#facc15]'
                              : 'bg-slate-100 text-slate-600 group-hover:bg-[#fef9c3] group-hover:text-[#0b1428]'
                          }`}
                        >
                          <Car className="h-4.5 w-4.5" aria-hidden="true" />
                        </span>
                        <div className="text-right tabular-nums">
                          <div className="font-display text-[17px] font-extrabold leading-tight text-[#0b1428]">
                            {formatINR(fare.totalFare)}
                          </div>
                          <div className="text-[11px] font-semibold text-slate-500">
                            {fare.ratePerKm ? `${formatINR(fare.ratePerKm)}/km` : 'Pkg rate'}
                          </div>
                        </div>
                      </div>

                      <div className="mt-2.5 font-display text-[14.5px] font-bold text-[#0b1428]">
                        {vehicle.name}
                      </div>
                      <div className="text-[11.5px] text-slate-500">{vehicle.models}</div>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5 text-[11.5px] font-medium text-slate-600 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        Max {vehicle.seats} seats
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Briefcase className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        {vehicle.bags} bags
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Passenger Selection & Details Form */}
          <form
            onSubmit={handleConfirmCab}
            className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 sm:p-5"
            noValidate
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h4 className="font-display text-[13.5px] font-bold text-[#0b1428]">
                  2. Passenger Selection &amp; Details
                </h4>
                <p className="mt-0.5 text-[12px] text-slate-500">
                  Certified capacity for {selectedOption.vehicle.name}:{' '}
                  <span className="font-semibold text-[#0b1428]">
                    up to {maxSeats} passengers
                  </span>
                </p>
              </div>

              {/* Passenger count selector with capacity disabling */}
              <div className="flex flex-wrap items-center gap-2">
                <div
                  className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-0.5"
                  role="group"
                  aria-label="Quick passenger count"
                >
                  {quickSeatOptions.map((count) => {
                    const exceeds = count > maxSeats;
                    const active = passengerCount === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        disabled={exceeds}
                        onClick={() => setPassengerCount(count)}
                        title={
                          exceeds
                            ? `Exceeds ${selectedOption.vehicle.name} max (${maxSeats} seats)`
                            : `${count} ${count === 1 ? 'passenger' : 'passengers'}`
                        }
                        className={`h-8 min-w-8 rounded-lg px-2 text-[12px] font-bold tabular-nums transition-colors ${
                          active
                            ? 'bg-[#0b1428] text-[#facc15]'
                            : exceeds
                              ? 'cursor-not-allowed text-slate-300 line-through'
                              : 'cursor-pointer text-slate-600 hover:bg-slate-100 hover:text-[#0b1428]'
                        }`}
                      >
                        {count}
                      </button>
                    );
                  })}
                </div>

                <div
                  className="inline-flex items-center rounded-xl border border-slate-200 bg-white"
                  role="group"
                  aria-label="Adjust passenger count"
                >
                  <button
                    type="button"
                    onClick={() => setPassengerCount((p) => Math.max(1, p - 1))}
                    disabled={passengerCount <= 1}
                    aria-label="Decrease passengers"
                    className="h-9 w-8 rounded-l-xl text-sm font-bold text-[#0b1428] hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                  >
                    −
                  </button>
                  <span className="min-w-9 text-center font-display text-[13.5px] font-extrabold text-[#0b1428] tabular-nums">
                    {passengerCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPassengerCount((p) => Math.min(maxSeats, p + 1))}
                    disabled={passengerCount >= maxSeats}
                    aria-label="Increase passengers"
                    className="h-9 w-8 rounded-r-xl text-sm font-bold text-[#0b1428] hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* Dynamic per-passenger detail blocks: strictly Full Name, Age, Mobile Number */}
            <div className="mt-4 space-y-2.5">
              {Array.from({ length: passengerCount }, (_, index) => {
                const traveller = travellers[index] ?? { name: '', age: '', phone: '' };
                const isPrimary = index === 0;
                const num = index + 1;
                return (
                  <div
                    key={num}
                    className="animate-fade-up rounded-xl border border-slate-200 bg-white p-3.5 transition-all"
                  >
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <span className="font-display text-[12.5px] font-bold text-[#0b1428]">
                        Passenger {num}
                      </span>
                      <span
                        className={`text-[10.5px] font-bold tracking-[0.06em] uppercase ${
                          isPrimary ? 'text-[#b45309]' : 'text-slate-400'
                        }`}
                      >
                        {isPrimary ? 'Primary Contact' : 'Additional Traveller'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1.5fr)_100px_minmax(0,1.25fr)]">
                      <div>
                        <label
                          htmlFor={`passenger-${num}-name`}
                          className="mb-1 block text-[10.5px] font-bold tracking-[0.06em] text-slate-500 uppercase"
                        >
                          Full Name{isPrimary ? ' *' : ''}
                        </label>
                        <input
                          id={`passenger-${num}-name`}
                          type="text"
                          value={traveller.name}
                          onChange={(e) => updateTraveller(index, 'name', e.target.value)}
                          placeholder="Full name"
                          className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/40 px-3 text-[13.5px] font-medium text-[#0b1428] placeholder:text-slate-400 focus:border-[#0b1428] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`passenger-${num}-age`}
                          className="mb-1 block text-[10.5px] font-bold tracking-[0.06em] text-slate-500 uppercase"
                        >
                          Age
                        </label>
                        <input
                          id={`passenger-${num}-age`}
                          type="number"
                          min={1}
                          max={120}
                          inputMode="numeric"
                          value={traveller.age ?? ''}
                          onChange={(e) => updateTraveller(index, 'age', e.target.value)}
                          placeholder="Yrs"
                          className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/40 px-3 text-[13.5px] font-medium text-[#0b1428] tabular-nums placeholder:text-slate-400 focus:border-[#0b1428] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`passenger-${num}-phone`}
                          className="mb-1 block text-[10.5px] font-bold tracking-[0.06em] text-slate-500 uppercase"
                        >
                          Mobile Number{isPrimary ? ' *' : ''}
                        </label>
                        <input
                          id={`passenger-${num}-phone`}
                          type="tel"
                          value={traveller.phone ?? ''}
                          onChange={(e) => updateTraveller(index, 'phone', e.target.value)}
                          placeholder="+91 98400 12345"
                          className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/40 px-3 text-[13.5px] font-medium text-[#0b1428] tabular-nums placeholder:text-slate-400 focus:border-[#0b1428] focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {error && (
              <p role="alert" className="mt-3 text-[13px] font-semibold text-red-600">
                {error}
              </p>
            )}

            <div className="mt-4 flex flex-col gap-3 border-t border-slate-200/80 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-[#ca8a04]" aria-hidden="true" />
                  <span>Pay after ride via UPI / Cash</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MessageCircle className="h-4 w-4 text-[#16a34a]" aria-hidden="true" />
                  <span>Instant WhatsApp dispatch to {CONTACT_INFO.phoneDisplay}</span>
                </span>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-gold-sheen inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#facc15] px-7 text-[14px] font-bold text-[#0b1428] shadow-[0_6px_18px_-8px_rgba(234,179,8,0.85)] whitespace-nowrap shrink-0 transition-all duration-150 hover:bg-[#eab308] hover:shadow-[0_10px_24px_-10px_rgba(234,179,8,0.95)] active:scale-97 disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b1428]"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isSubmitting
                    ? 'Confirming...'
                    : `Confirm Cab · ${formatINR(selectedOption.fare.totalFare)}`}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
