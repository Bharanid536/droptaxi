import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Clock,
  MessageCircle,
  Phone,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { CONTACT_INFO } from '../data/travelData';
import { buildBookingWhatsAppUrl } from '../services/api';
import { formatINR } from '../services/fareEngine';
import {
  TRIP_STATUS_STEPS,
  type BookingRecord,
  type TripStatus,
} from '../types/travel';
import { LiveTripMap } from './LiveTripMap';
import { TripStatusTracker } from './TripStatusTracker';

interface LiveTripTrackerModalProps {
  booking: BookingRecord | null;
  onClose: () => void;
  onStatusChange: (bookingId: string, status: TripStatus) => void;
  onCancelBooking: (bookingId: string) => void;
}

export function LiveTripTrackerModal({
  booking,
  onClose,
  onStatusChange,
  onCancelBooking,
}: LiveTripTrackerModalProps) {
  const [confirmCancel, setConfirmCancel] = useState(false);

  useEffect(() => {
    setConfirmCancel(false);
  }, [booking?.id]);

  useEffect(() => {
    if (!booking) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [booking, onClose]);

  if (!booking) return null;

  const isUpcoming = booking.status !== 'Completed' && booking.status !== 'Cancelled';
  const currentStepIdx =
    booking.status === 'Cancelled' ? -1 : TRIP_STATUS_STEPS.indexOf(booking.status);
  const nextStatus =
    currentStepIdx >= 0 && currentStepIdx < TRIP_STATUS_STEPS.length - 1
      ? TRIP_STATUS_STEPS[currentStepIdx + 1]
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#070d1b]/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-tracker-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-pop max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white shadow-2xl">
        {/* Sticky navy-accented header */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-100 bg-white px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold tracking-[0.12em] text-[#b45309] uppercase">
                Live Trip Tracking · {booking.id}
              </span>
            </div>
            <h2
              id="live-tracker-title"
              className="font-display mt-0.5 flex flex-wrap items-center gap-2 text-[18px] font-extrabold text-[#0b1428] sm:text-[20px]"
            >
              <span>{booking.pickup}</span>
              <ArrowRight className="h-4 w-4 text-[#eab308] shrink-0" aria-hidden="true" />
              <span>{booking.drop}</span>
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-slate-500 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                {booking.pickupDate}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {booking.pickupTime}
              </span>
              <span className="font-semibold text-[#0b1428]">
                {booking.vehicle.name} · {formatINR(booking.fareBreakdown.totalFare)}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close live trip tracking"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 hover:text-[#0b1428] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 sm:p-6">
          {/* Status Tracker */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <TripStatusTracker status={booking.status} compact />
          </div>

          {/* Live Google Map + Telemetry */}
          <LiveTripMap booking={booking} onStatusChange={onStatusChange} />

          {/* Inline Cancel Trip confirmation */}
          {confirmCancel && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px]">
              <span className="font-semibold text-red-800">
                Are you sure you want to cancel trip {booking.id}?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onCancelBooking(booking.id);
                    setConfirmCancel(false);
                    onClose();
                  }}
                  className="rounded-lg bg-red-700 px-3.5 py-1.5 text-[12px] font-bold text-white hover:bg-red-800 cursor-pointer"
                >
                  Yes, Cancel Trip
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCancel(false)}
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-[12px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Keep Riding
                </button>
              </div>
            </div>
          )}

          {/* Action Bar: Emergency Call Driver, WhatsApp, Advance Status, Cancel Trip */}
          <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={CONTACT_INFO.phoneHref}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#facc15] px-5 text-[13.5px] font-bold text-[#0b1428] shadow-xs transition-colors hover:bg-[#eab308]"
              >
                <Phone className="h-4 w-4" aria-hidden="true" />
                <span>Call Driver</span>
              </a>

              <a
                href={buildBookingWhatsAppUrl(booking)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#16a34a] px-4 text-[13px] font-bold text-white transition-colors hover:bg-[#15803d]"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>WhatsApp</span>
              </a>

              {nextStatus && (
                <button
                  type="button"
                  onClick={() => onStatusChange(booking.id, nextStatus)}
                  className="inline-flex h-11 items-center justify-center rounded-xl bg-[#0b1428] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#13203d] cursor-pointer"
                >
                  Mark as {nextStatus}
                </button>
              )}
            </div>

            {isUpcoming && (
              <button
                type="button"
                onClick={() => setConfirmCancel(true)}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white px-4 text-[13px] font-bold text-red-700 transition-colors hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Cancel Trip</span>
              </button>
            )}
          </div>

          <p className="inline-flex items-center gap-1.5 text-[11.5px] text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-[#ca8a04] shrink-0" aria-hidden="true" />
            <span>
              24/7 dispatch desk {CONTACT_INFO.phoneDisplay}. Vehicle position and telemetry are
              simulated for preview. Map data &copy; Google.
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
