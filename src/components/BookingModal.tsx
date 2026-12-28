import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  Info,
  MapPin,
  MessageCircle,
  Moon,
  Navigation,
  Phone,
  Plane,
  Route,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { CONTACT_INFO } from '../data/travelData';
import {
  buildBookingWhatsAppUrl,
  createBookingRecordSync,
  searchAvailableCabs,
  triggerWhatsAppNewTab,
} from '../services/api';
import {
  buildCabSearchOptions,
  formatDurationFromKm,
  formatINR,
  validateIndianPhone,
} from '../services/fareEngine';
import {
  TRIP_STATUS_STEPS,
  type BookingDraft,
  type BookingRecord,
  type CabSearchOption,
  type TripStatus,
} from '../types/travel';
import { TripStatusTracker } from './TripStatusTracker';

interface BookingModalProps {
  draft: BookingDraft | null;
  onClose: () => void;
  onConfirm: (booking: BookingRecord) => void;
  onStatusChange: (bookingId: string, status: TripStatus) => void;
}

const TRIP_TYPE_LABELS: Record<BookingDraft['tripType'], string> = {
  'one-way': 'One-Way Drop',
  'round-trip': 'Round Trip',
  airport: 'Airport Transfer',
  local: 'Local Hourly Rental',
};

export function BookingModal({
  draft,
  onClose,
  onConfirm,
  onStatusChange,
}: BookingModalProps) {
  const [cabOptions, setCabOptions] = useState<CabSearchOption[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('sedan');
  const [customPickup, setCustomPickup] = useState('');
  const [customDrop, setCustomDrop] = useState('');
  const [customDistanceInput, setCustomDistanceInput] = useState('');
  const [passengerCount, setPassengerCount] = useState<number>(2);
  const [passengerName, setPassengerName] = useState('');
  const [passengerPhone, setPassengerPhone] = useState('');
  const [passengerEmail, setPassengerEmail] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [autoDispatchTriggered, setAutoDispatchTriggered] = useState(false);
  const [error, setError] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState<BookingRecord | null>(null);

  useEffect(() => {
    if (!draft) return;
    let cancelled = false;
    setConfirmedBooking(null);
    setAutoDispatchTriggered(false);
    setCustomPickup(draft.pickup);
    setCustomDrop(draft.drop);
    setCustomDistanceInput(String(draft.distanceKm));
    setPassengerCount(draft.passengerCount ?? 2);
    setError('');
    setIsSearching(true);

    searchAvailableCabs(draft).then((results) => {
      if (cancelled) return;
      setCabOptions(results);
      const preferred =
        draft.preselectedVehicleId &&
        results.some((r) => r.vehicle.id === draft.preselectedVehicleId)
          ? draft.preselectedVehicleId
          : results[0]?.vehicle.id ?? 'sedan';
      setSelectedVehicleId(preferred);
      setIsSearching(false);
    });

    return () => {
      cancelled = true;
    };
  }, [draft]);

  useEffect(() => {
    if (!draft) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [draft, onClose]);

  const effectiveDraft = useMemo<BookingDraft | null>(() => {
    if (!draft) return null;
    const pickup = customPickup.trim() || draft.pickup;
    const drop = customDrop.trim() || draft.drop;

    if (draft.tripType === 'local') {
      return { ...draft, pickup, drop };
    }

    const parsedKm = Number(customDistanceInput);
    const minKm = draft.tripType === 'airport' ? 15 : 20;
    const validKm =
      Number.isFinite(parsedKm) && parsedKm >= minKm
        ? Math.round(parsedKm)
        : draft.distanceKm;
    const distanceChanged = validKm !== draft.distanceKm;
    const oneWayKm =
      draft.tripType === 'round-trip'
        ? Math.max(1, Math.round(validKm / 2))
        : validKm;

    return {
      ...draft,
      pickup,
      drop,
      distanceKm: validKm,
      oneWayDistanceKm: oneWayKm,
      duration: distanceChanged
        ? formatDurationFromKm(oneWayKm)
        : draft.duration,
    };
  }, [draft, customPickup, customDrop, customDistanceInput]);

  const effectiveCabOptions = useMemo<CabSearchOption[]>(() => {
    if (!effectiveDraft) return cabOptions;
    if (cabOptions.length === 0) return [];
    return buildCabSearchOptions(effectiveDraft);
  }, [effectiveDraft, cabOptions]);

  const selectedOption =
    effectiveCabOptions.find((opt) => opt.vehicle.id === selectedVehicleId) ??
    effectiveCabOptions[0];
  const maxSeats = selectedOption?.vehicle.seats ?? 4;

  // Keep passengerCount within selected vehicle capacity when switching vehicles
  useEffect(() => {
    if (passengerCount > maxSeats) {
      setPassengerCount(maxSeats);
    }
  }, [maxSeats, passengerCount]);

  if (!draft || !effectiveDraft) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedOption) return;
    setError('');

    if (effectiveDraft.pickup.trim().length < 2) {
      setError('Please enter a valid pickup location.');
      return;
    }

    if (effectiveDraft.tripType !== 'local' && effectiveDraft.drop.trim().length < 2) {
      setError('Please enter a valid drop location.');
      return;
    }

    if (passengerName.trim().length < 2) {
      setError('Please enter the passenger full name.');
      return;
    }

    const phoneCheck = validateIndianPhone(passengerPhone);
    if (!phoneCheck.valid) {
      setError('Enter a valid 10-digit Indian mobile number (e.g. +91 98400 12345).');
      return;
    }

    if (pickupAddress.trim().length < 5) {
      setError('Please enter a pickup landmark or street address.');
      return;
    }

    setIsSubmitting(true);
    try {
      // Create synchronously inside user gesture so new-tab WhatsApp dispatch is not popup-blocked
      const saved = createBookingRecordSync(
        effectiveDraft,
        selectedOption.vehicle,
        selectedOption.fare,
        {
          name: passengerName.trim(),
          phone: phoneCheck.normalized,
          email: passengerEmail.trim() || undefined,
          pickupAddress: pickupAddress.trim(),
        },
        passengerCount
      );

      const whatsappUrl = buildBookingWhatsAppUrl(saved);
      const launched = triggerWhatsAppNewTab(whatsappUrl);
      setAutoDispatchTriggered(launched);

      onConfirm(saved);
      setConfirmedBooking(saved);
      setPassengerName('');
      setPassengerPhone('');
      setPassengerEmail('');
      setPickupAddress('');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAdvanceConfirmedStatus = () => {
    if (!confirmedBooking || confirmedBooking.status === 'Cancelled') return;
    const currentIdx = TRIP_STATUS_STEPS.indexOf(confirmedBooking.status);
    if (currentIdx < 0 || currentIdx >= TRIP_STATUS_STEPS.length - 1) return;
    const nextStatus = TRIP_STATUS_STEPS[currentIdx + 1];
    onStatusChange(confirmedBooking.id, nextStatus);
    setConfirmedBooking({
      ...confirmedBooking,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#070d1b]/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-pop max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-100 bg-white px-6 py-4">
          <div className="min-w-0">
            <p className="text-[11px] font-bold tracking-[0.12em] text-[#b45309] uppercase">
              {TRIP_TYPE_LABELS[draft.tripType]}
              {draft.tripType === 'round-trip' ? ` · ${draft.totalDays} Days` : ''}
            </p>
            <h2
              id="booking-modal-title"
              className="font-display mt-0.5 flex flex-wrap items-center gap-2 text-[18px] font-extrabold text-[#0b1428] sm:text-[19px]"
            >
              <span className="break-words">{effectiveDraft.pickup}</span>
              <ArrowRight className="h-4 w-4 text-[#eab308] shrink-0" aria-hidden="true" />
              <span className="break-words">
                {effectiveDraft.tripType === 'local'
                  ? effectiveDraft.localPackage
                  : effectiveDraft.drop}
              </span>
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-slate-500 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                {effectiveDraft.pickupDate}
                {effectiveDraft.returnDate ? ` → ${effectiveDraft.returnDate}` : ''}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {effectiveDraft.pickupTime}
              </span>
              <span>
                Est. {selectedOption ? selectedOption.fare.distanceKm : effectiveDraft.distanceKm}{' '}
                km · {effectiveDraft.duration}
              </span>
              {effectiveDraft.flightNumber && (
                <span className="inline-flex items-center gap-1 font-semibold text-[#0b1428]">
                  <Plane className="h-3.5 w-3.5 text-[#b45309]" aria-hidden="true" />
                  {effectiveDraft.flightNumber}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking modal"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-[#0b1428] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {confirmedBooking ? (
          <div className="p-6 sm:p-8">
            <div className="flex flex-col items-center text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
              </span>
              <p className="mt-3 text-[11px] font-bold tracking-[0.12em] text-emerald-700 uppercase">
                Booking Saved
              </p>
              <h3 className="font-display mt-1 text-2xl font-extrabold text-[#0b1428]">
                {confirmedBooking.id}
              </h3>
              <p className="mt-1.5 max-w-md text-[13.5px] text-slate-600">
                {autoDispatchTriggered
                  ? 'WhatsApp dispatch opened in a new tab with your full booking details ready to send. If it did not open, tap Confirm via WhatsApp below.'
                  : 'Your trip is saved under My Trips. Tap Confirm via WhatsApp below to send your booking details with one tap.'}
              </p>
            </div>

            {/* Trip Status Tracker */}
            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 px-4 py-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold tracking-[0.08em] text-slate-500 uppercase">
                  Live Trip Status
                </span>
                {confirmedBooking.status !== 'Completed' &&
                  confirmedBooking.status !== 'Cancelled' && (
                    <button
                      type="button"
                      onClick={handleAdvanceConfirmedStatus}
                      className="text-[11.5px] font-bold text-[#b45309] hover:text-[#92400e] cursor-pointer"
                    >
                      Simulate next step
                    </button>
                  )}
              </div>
              <TripStatusTracker status={confirmedBooking.status} />
            </div>

            {/* Full Fare & Booking Summary */}
            <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4 text-[13.5px]">
              <div className="grid grid-cols-2 gap-3 pb-3 border-b border-slate-100">
                <div>
                  <div className="text-[10.5px] font-bold text-slate-400 uppercase">Vehicle</div>
                  <div className="mt-0.5 font-semibold text-[#0b1428]">
                    {confirmedBooking.vehicle.name}
                  </div>
                  <div className="text-[11.5px] text-slate-500">
                    {confirmedBooking.vehicle.models}
                  </div>
                </div>
                <div>
                  <div className="text-[10.5px] font-bold text-slate-400 uppercase">Passenger</div>
                  <div className="mt-0.5 font-semibold text-[#0b1428]">
                    {confirmedBooking.passenger.name} ({confirmedBooking.passengerCount}{' '}
                    {confirmedBooking.passengerCount === 1 ? 'Rider' : 'Riders'})
                  </div>
                  <div className="text-[11.5px] text-slate-500 tabular-nums">
                    {confirmedBooking.passenger.phone}
                  </div>
                </div>
              </div>

              <div className="mt-3 space-y-1.5 text-[13px] tabular-nums">
                <div className="flex justify-between text-slate-600">
                  <span>
                    Base fare ({confirmedBooking.fareBreakdown.distanceKm} km
                    {confirmedBooking.fareBreakdown.ratePerKm
                      ? ` × ${formatINR(confirmedBooking.fareBreakdown.ratePerKm)}/km`
                      : ''}
                    )
                  </span>
                  <span className="font-semibold text-[#0b1428]">
                    {formatINR(confirmedBooking.fareBreakdown.baseFare)}
                  </span>
                </div>
                {confirmedBooking.fareBreakdown.driverBatta > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Driver batta ({confirmedBooking.totalDays} days)</span>
                    <span className="font-semibold text-[#0b1428]">
                      {formatINR(confirmedBooking.fareBreakdown.driverBatta)}
                    </span>
                  </div>
                )}
                {confirmedBooking.fareBreakdown.nightCharge > 0 && (
                  <div className="flex justify-between text-amber-800">
                    <span>Night pickup allowance</span>
                    <span className="font-semibold">
                      {formatINR(confirmedBooking.fareBreakdown.nightCharge)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-100 pt-2 text-[15px] font-extrabold text-[#0b1428]">
                  <span>Estimated Total</span>
                  <span>{formatINR(confirmedBooking.fareBreakdown.totalFare)}</span>
                </div>
                <p className="text-[11.5px] text-slate-500">
                  {confirmedBooking.fareBreakdown.note}
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              <a
                href={buildBookingWhatsAppUrl(confirmedBooking)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-[#16a34a] px-5 text-[13.5px] font-bold text-white transition-colors hover:bg-[#15803d]"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>Confirm via WhatsApp</span>
              </a>
              <a
                href={CONTACT_INFO.phoneHref}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 text-[13px] font-semibold text-[#0b1428] hover:bg-slate-50 tabular-nums"
              >
                <Phone className="h-4 w-4 text-[#ca8a04]" aria-hidden="true" />
                <span>Call Desk</span>
              </a>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-11 items-center justify-center rounded-lg bg-[#0b1428] px-5 text-[13.5px] font-semibold text-white hover:bg-[#13203d] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6" noValidate>
            {/* Route & Distance refinement */}
            <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <h3 className="font-display text-[13px] font-bold text-[#0b1428]">
                  Trip route &amp; distance
                </h3>
                <span className="text-[11px] font-medium text-slate-500">
                  {effectiveDraft.tripType === 'local'
                    ? 'Fixed hourly package'
                    : 'Adjust km to recalculate live fare'}
                </span>
              </div>
              <div
                className={`grid grid-cols-1 gap-3 ${
                  effectiveDraft.tripType === 'local'
                    ? 'sm:grid-cols-2'
                    : 'sm:grid-cols-[1fr_1fr_132px]'
                }`}
              >
                <div>
                  <label
                    htmlFor="modal-pickup"
                    className="mb-1 flex items-center gap-1 text-[11px] font-bold tracking-[0.06em] text-slate-500 uppercase"
                  >
                    <MapPin className="h-3 w-3 text-slate-400" aria-hidden="true" />
                    Pickup
                  </label>
                  <input
                    id="modal-pickup"
                    type="text"
                    value={customPickup}
                    onChange={(e) => setCustomPickup(e.target.value)}
                    placeholder={draft.pickup}
                    className="h-9.5 w-full rounded-lg border border-slate-200 bg-white px-3 text-[13px] font-medium text-[#0b1428] focus:border-[#0b1428] focus:outline-none"
                  />
                </div>
                {effectiveDraft.tripType === 'local' ? (
                  <div>
                    <div className="mb-1 text-[11px] font-bold tracking-[0.06em] text-slate-500 uppercase">
                      Package
                    </div>
                    <div className="flex h-9.5 items-center rounded-lg border border-slate-200 bg-slate-100 px-3 text-[13px] font-semibold text-slate-700">
                      {effectiveDraft.localPackage}
                    </div>
                  </div>
                ) : (
                  <>
                    <div>
                      <label
                        htmlFor="modal-drop"
                        className="mb-1 flex items-center gap-1 text-[11px] font-bold tracking-[0.06em] text-slate-500 uppercase"
                      >
                        <Navigation className="h-3 w-3 text-slate-400" aria-hidden="true" />
                        Drop
                      </label>
                      <input
                        id="modal-drop"
                        type="text"
                        value={customDrop}
                        onChange={(e) => setCustomDrop(e.target.value)}
                        placeholder={draft.drop}
                        className="h-9.5 w-full rounded-lg border border-slate-200 bg-white px-3 text-[13px] font-medium text-[#0b1428] focus:border-[#0b1428] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="modal-distance"
                        className="mb-1 flex items-center gap-1 text-[11px] font-bold tracking-[0.06em] text-slate-500 uppercase"
                      >
                        <Route className="h-3 w-3 text-slate-400" aria-hidden="true" />
                        Distance (km)
                      </label>
                      <input
                        id="modal-distance"
                        type="number"
                        min={effectiveDraft.tripType === 'airport' ? 15 : 20}
                        max={3000}
                        step={5}
                        value={customDistanceInput}
                        onChange={(e) => setCustomDistanceInput(e.target.value)}
                        className="h-9.5 w-full rounded-lg border border-slate-200 bg-white px-3 text-[13px] font-bold text-[#0b1428] tabular-nums focus:border-[#0b1428] focus:outline-none"
                      />
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Cab selection with async skeleton */}
            <div>
              <h3 className="font-display text-[14px] font-bold text-[#0b1428]">
                1. Choose your cab
              </h3>

              {isSearching ? (
                <div
                  className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                  aria-label="Searching available cabs"
                  aria-busy="true"
                >
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="skeleton-shimmer h-24 rounded-xl border border-slate-200/70"
                    />
                  ))}
                </div>
              ) : (
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {effectiveCabOptions.map(({ vehicle, fare }) => {
                    const isSelected = vehicle.id === selectedVehicleId;
                    return (
                      <button
                        key={vehicle.id}
                        type="button"
                        onClick={() => setSelectedVehicleId(vehicle.id)}
                        className={`flex flex-col rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'border-[#0b1428] bg-[#fefce8] ring-1 ring-[#0b1428]/10'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex w-full items-start justify-between gap-2">
                          <div>
                            <div className="font-display text-[15px] font-bold text-[#0b1428]">
                              {vehicle.name}
                            </div>
                            <div className="text-[12px] text-slate-500">{vehicle.models}</div>
                          </div>
                          <div className="text-right">
                            <div className="font-display text-[17px] font-extrabold text-[#0b1428] tabular-nums">
                              {formatINR(fare.totalFare)}
                            </div>
                            {fare.ratePerKm && (
                              <div className="text-[10.5px] font-medium text-slate-500 tabular-nums">
                                {formatINR(fare.ratePerKm)}/km
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-slate-600 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                            {vehicle.seats} seats
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Briefcase className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                            {vehicle.bags} bags
                          </span>
                          <span>AC</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Live itemized fare breakdown */}
            {!isSearching && selectedOption && (
              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/90 p-4 text-[13px]">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-bold tracking-[0.08em] text-slate-500 uppercase">
                    Fare Breakdown — {selectedOption.vehicle.name}
                  </span>
                  {selectedOption.fare.isNightPickup && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800">
                      <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                      Night pickup
                    </span>
                  )}
                </div>
                <div className="space-y-1.5 tabular-nums">
                  <div className="flex justify-between text-slate-600">
                    <span>
                      Base fare ({selectedOption.fare.distanceKm} km
                      {selectedOption.fare.ratePerKm
                        ? ` × ${formatINR(selectedOption.fare.ratePerKm)}/km`
                        : ''}
                      )
                    </span>
                    <span className="font-semibold text-[#0b1428]">
                      {formatINR(selectedOption.fare.baseFare)}
                    </span>
                  </div>
                  {selectedOption.fare.driverBatta > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>
                        Driver batta ({selectedOption.fare.totalDays}{' '}
                        {selectedOption.fare.totalDays === 1 ? 'day' : 'days'} ×{' '}
                        {formatINR(selectedOption.vehicle.driverBattaPerDay)})
                      </span>
                      <span className="font-semibold text-[#0b1428]">
                        {formatINR(selectedOption.fare.driverBatta)}
                      </span>
                    </div>
                  )}
                  {selectedOption.fare.nightCharge > 0 && (
                    <div className="flex justify-between text-amber-800">
                      <span>Night charge (10 PM – 5 AM)</span>
                      <span className="font-semibold">
                        +{formatINR(selectedOption.fare.nightCharge)}
                      </span>
                    </div>
                  )}
                  <div className="mt-1 flex items-center gap-1.5 pt-1.5 border-t border-slate-200/70 text-[11.5px] text-slate-500">
                    <Info className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span>{selectedOption.fare.note}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Passenger form */}
            <div className="mt-6 border-t border-slate-100 pt-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-[14px] font-bold text-[#0b1428]">
                  2. Passenger details
                </h3>

                {/* Passenger Count selector (bounded by selected vehicle seat count) */}
                <div className="inline-flex items-center gap-2">
                  <span className="text-[11.5px] font-semibold text-slate-600">
                    Passengers (max {maxSeats}):
                  </span>
                  <div
                    className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50"
                    role="group"
                    aria-label="Passenger count"
                  >
                    <button
                      type="button"
                      onClick={() => setPassengerCount((prev) => Math.max(1, prev - 1))}
                      disabled={passengerCount <= 1}
                      aria-label="Decrease passenger count"
                      className="h-8 w-8 text-sm font-bold text-[#0b1428] hover:bg-slate-200/70 disabled:opacity-40 cursor-pointer rounded-l-lg"
                    >
                      −
                    </button>
                    <span className="min-w-8 text-center font-display text-[13px] font-extrabold text-[#0b1428] tabular-nums">
                      {passengerCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPassengerCount((prev) => Math.min(maxSeats, prev + 1))}
                      disabled={passengerCount >= maxSeats}
                      aria-label="Increase passenger count"
                      className="h-8 w-8 text-sm font-bold text-[#0b1428] hover:bg-slate-200/70 disabled:opacity-40 cursor-pointer rounded-r-lg"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="passenger-name"
                    className="mb-1 block text-[12px] font-semibold text-slate-700"
                  >
                    Full Name *
                  </label>
                  <input
                    id="passenger-name"
                    type="text"
                    value={passengerName}
                    onChange={(e) => {
                      setError('');
                      setPassengerName(e.target.value);
                    }}
                    placeholder="Your full name"
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 text-[13.5px] text-[#0b1428] focus:border-[#0b1428] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="passenger-phone"
                    className="mb-1 block text-[12px] font-semibold text-slate-700"
                  >
                    Indian Mobile (+91) *
                  </label>
                  <input
                    id="passenger-phone"
                    type="tel"
                    value={passengerPhone}
                    onChange={(e) => {
                      setError('');
                      setPassengerPhone(e.target.value);
                    }}
                    placeholder="+91 98400 12345"
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 text-[13.5px] text-[#0b1428] tabular-nums focus:border-[#0b1428] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pickup-address"
                    className="mb-1 block text-[12px] font-semibold text-slate-700"
                  >
                    Pickup Address / Landmark *
                  </label>
                  <input
                    id="pickup-address"
                    type="text"
                    value={pickupAddress}
                    onChange={(e) => {
                      setError('');
                      setPickupAddress(e.target.value);
                    }}
                    placeholder="Door no., street or landmark"
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 text-[13.5px] text-[#0b1428] focus:border-[#0b1428] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="passenger-email"
                    className="mb-1 block text-[12px] font-semibold text-slate-700"
                  >
                    Email (optional)
                  </label>
                  <input
                    id="passenger-email"
                    type="email"
                    value={passengerEmail}
                    onChange={(e) => setPassengerEmail(e.target.value)}
                    placeholder="For GST receipt / itinerary"
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 text-[13.5px] text-[#0b1428] focus:border-[#0b1428] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {error && (
              <p role="alert" className="mt-3 text-[13px] font-medium text-red-600">
                {error}
              </p>
            )}

            {/* Fare total & submit */}
            <div className="mt-6 flex flex-col gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11.5px] text-slate-500">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#ca8a04]" aria-hidden="true" />
                  <span>Pay after ride via UPI / Cash. No advance required.</span>
                </div>
                <div className="mt-0.5 font-display text-[22px] font-extrabold text-[#0b1428] tabular-nums">
                  {selectedOption ? formatINR(selectedOption.fare.totalFare) : '—'}{' '}
                  {selectedOption && (
                    <span className="text-[12.5px] font-medium text-slate-500">
                      ({selectedOption.vehicle.name})
                    </span>
                  )}
                </div>
              </div>
              <button
                type="submit"
                disabled={isSearching || isSubmitting || !selectedOption}
                className="inline-flex h-11 items-center justify-center rounded-lg bg-[#facc15] px-6 text-[13.5px] font-bold text-[#0b1428] transition-all hover:bg-[#eab308] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
              >
                {isSubmitting ? 'Booking...' : 'Book Now'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
