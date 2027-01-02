import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Calendar,
  Clock,
  Edit3,
  LogOut,
  MessageCircle,
  Navigation,
  Phone,
  Trash2,
  User,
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
import { PickupTimePicker } from './PickupTimePicker';
import { TripStatusTracker } from './TripStatusTracker';
import { GoogleSignInButton } from './GoogleSignInButton';

interface AccountModalProps {
  isOpen: boolean;
  signedInUser: string | null;
  googleEmail?: string | null;
  isSigningIn?: boolean;
  bookings: BookingRecord[];
  onClose: () => void;
  onSignIn: (phoneOrEmail: string) => void;
  onGoogleSignIn: () => Promise<unknown>;
  onSignOut: () => void;
  onModifyBooking: (bookingId: string, pickupDate: string, pickupTime: string) => void;
  onStatusChange: (bookingId: string, status: TripStatus) => void;
  onCancelBooking: (bookingId: string) => void;
  onTrackTrip: (bookingId: string) => void;
}

type TripFilter = 'all' | 'upcoming' | 'completed' | 'cancelled';

export function AccountModal({
  isOpen,
  signedInUser,
  googleEmail,
  isSigningIn = false,
  bookings,
  onClose,
  onSignIn,
  onGoogleSignIn,
  onSignOut,
  onModifyBooking,
  onStatusChange,
  onCancelBooking,
  onTrackTrip,
}: AccountModalProps) {
  const [identifier, setIdentifier] = useState('');
  const [loginError, setLoginError] = useState('');
  const [tripFilter, setTripFilter] = useState<TripFilter>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const counts = useMemo(() => {
    let upcoming = 0;
    let completed = 0;
    let cancelled = 0;
    bookings.forEach((b) => {
      if (b.status === 'Cancelled') cancelled += 1;
      else if (b.status === 'Completed') completed += 1;
      else upcoming += 1;
    });
    return { all: bookings.length, upcoming, completed, cancelled };
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (tripFilter === 'upcoming') {
        return b.status !== 'Completed' && b.status !== 'Cancelled';
      }
      if (tripFilter === 'completed') return b.status === 'Completed';
      if (tripFilter === 'cancelled') return b.status === 'Cancelled';
      return true;
    });
  }, [bookings, tripFilter]);

  if (!isOpen) return null;

  const handleLogin = (e: FormEvent) => {
    e.preventDefault();
    setLoginError('');
    const trimmed = identifier.trim();
    if (trimmed.length < 5) {
      setLoginError('Enter a valid mobile number or email address.');
      return;
    }
    onSignIn(trimmed);
    setIdentifier('');
  };

  const startEditing = (booking: BookingRecord) => {
    setConfirmCancelId(null);
    setEditingId(booking.id);
    setEditDate(booking.pickupDate);
    setEditTime(booking.pickupTime);
  };

  const saveEdit = (bookingId: string) => {
    if (!editDate || !editTime) return;
    onModifyBooking(bookingId, editDate, editTime);
    setEditingId(null);
  };

  const handleAdvanceStatus = (booking: BookingRecord) => {
    if (booking.status === 'Cancelled') return;
    const idx = TRIP_STATUS_STEPS.indexOf(booking.status);
    if (idx < 0 || idx >= TRIP_STATUS_STEPS.length - 1) return;
    onStatusChange(booking.id, TRIP_STATUS_STEPS[idx + 1]);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#070d1b]/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-pop max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-6 py-4">
          <h2 id="account-modal-title" className="font-display text-[18px] font-extrabold text-[#0b1428]">
            {signedInUser ? 'My Trips & Account' : 'My Trips & Login'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          {!signedInUser && !googleEmail ? (
            <div className="mb-6 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="text-[13px] font-bold text-[#0b1428]">
                    Sync bookings &amp; enable summary emails
                  </div>
                  <p className="text-[12px] text-slate-600">
                    Sign in with Google to save trips securely in the cloud and send booking
                    confirmations via Gmail.
                  </p>
                </div>
                <GoogleSignInButton
                  onClick={() => void onGoogleSignIn()}
                  isLoading={isSigningIn}
                />
              </div>

              <form onSubmit={handleLogin} className="border-t border-slate-200 pt-3" noValidate>
                <label
                  htmlFor="login-identifier"
                  className="mb-1.5 block text-[11.5px] font-semibold text-slate-600"
                >
                  Or continue with an optional local profile
                </label>
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <input
                    id="login-identifier"
                    type="text"
                    value={identifier}
                    onChange={(e) => {
                      setLoginError('');
                      setIdentifier(e.target.value);
                    }}
                    placeholder="+91 98400 12345"
                    className="h-10 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-[13.5px] text-[#0b1428] focus:border-[#0b1428] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex h-10 items-center justify-center rounded-lg bg-[#0b1428] px-5 text-[13px] font-semibold text-white hover:bg-[#13203d] cursor-pointer whitespace-nowrap"
                  >
                    Continue
                  </button>
                </div>
                {loginError && (
                  <p role="alert" className="mt-2 text-[12.5px] font-medium text-red-600">
                    {loginError}
                  </p>
                )}
              </form>
            </div>
          ) : (
            <div className="mb-5 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#facc15] text-[#0b1428]">
                  <User className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="truncate text-[13.5px] font-semibold text-[#0b1428]">
                  {googleEmail || signedInUser}
                </span>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-slate-600 hover:text-[#0b1428] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          )}

          {/* Filter tabs: All / Upcoming / Completed / Cancelled */}
          <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-slate-100 pb-3">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'upcoming', label: 'Upcoming' },
                { id: 'completed', label: 'Completed' },
                { id: 'cancelled', label: 'Cancelled' },
              ] as { id: TripFilter; label: string }[]
            ).map((tab) => {
              const active = tripFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTripFilter(tab.id)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0b1428] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-[#0b1428]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`tabular-nums text-[11px] ${
                      active ? 'text-[#facc15]' : 'text-slate-500'
                    }`}
                  >
                    {counts[tab.id]}
                  </span>
                </button>
              );
            })}
          </div>

          {filteredBookings.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-[13.5px] text-slate-500">
              {tripFilter === 'all'
                ? 'No trips booked yet. Select any route or search cabs to confirm your first ride.'
                : `No ${tripFilter} trips found.`}
            </p>
          ) : (
            <div className="space-y-4">
              {filteredBookings.map((booking) => {
                const isEditing = editingId === booking.id;
                const isConfirmingCancel = confirmCancelId === booking.id;
                const isUpcoming =
                  booking.status !== 'Completed' && booking.status !== 'Cancelled';

                return (
                  <div
                    key={booking.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-bold tracking-[0.06em] text-slate-500 tabular-nums uppercase">
                          {booking.id} · {booking.tripType.replace('-', ' ')}
                        </div>
                        <h3 className="font-display mt-0.5 text-[16px] font-extrabold text-[#0b1428]">
                          {booking.pickup} → {booking.drop}
                        </h3>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-slate-500 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                            {booking.pickupDate}
                            {booking.returnDate ? ` → ${booking.returnDate}` : ''}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            {booking.pickupTime}
                          </span>
                          <span>
                            {booking.vehicle.name} · {booking.passengerCount ?? 1}{' '}
                            {(booking.passengerCount ?? 1) === 1 ? 'Rider' : 'Riders'}
                          </span>
                        </div>
                        {(booking.syncedToCloud || booking.emailStatus === 'sent') && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                            {booking.syncedToCloud && (
                              <span className="text-emerald-700">Cloud synced</span>
                            )}
                            {booking.emailStatus === 'sent' && (
                              <span className="text-emerald-700">
                                · Email sent
                                {booking.emailRecipient ? ` to ${booking.emailRecipient}` : ''}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="text-right">
                        <div className="font-display text-[19px] font-extrabold text-[#0b1428] tabular-nums">
                          {formatINR(booking.fareBreakdown.totalFare)}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {booking.distanceKm} km
                        </div>
                      </div>
                    </div>

                    {/* Trip Status Tracker */}
                    <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5">
                      <TripStatusTracker status={booking.status} compact />
                    </div>

                    {/* Inline Date/Time Modify Form */}
                    {isEditing && (
                      <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[170px_1fr] sm:items-end">
                          <div>
                            <label
                              htmlFor={`edit-date-${booking.id}`}
                              className="mb-1.5 block text-[10px] font-bold tracking-[0.08em] text-slate-600 uppercase"
                            >
                              New Pickup Date
                            </label>
                            <input
                              id={`edit-date-${booking.id}`}
                              type="date"
                              value={editDate}
                              onChange={(e) => setEditDate(e.target.value)}
                              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[12.5px] font-semibold text-[#0b1428] tabular-nums"
                            />
                          </div>
                          <PickupTimePicker
                            idPrefix={`edit-time-${booking.id}`}
                            value={editTime}
                            onChange={setEditTime}
                            label="New Pickup Time"
                            compact
                          />
                        </div>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-amber-200/70 pt-2.5">
                          <span className="text-[11.5px] text-amber-900">
                            Night charge updates automatically for 10:00 PM – 05:00 AM pickups.
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="h-8 rounded-lg border border-slate-200 bg-white px-3 text-[12px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => saveEdit(booking.id)}
                              className="h-8 rounded-lg bg-[#0b1428] px-4 text-[12px] font-bold text-white hover:bg-[#13203d] cursor-pointer"
                            >
                              Save Changes
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Inline Cancel Confirmation */}
                    {isConfirmingCancel && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12.5px]">
                        <span className="font-semibold text-red-800">
                          Cancel booking {booking.id}?
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onCancelBooking(booking.id);
                              setConfirmCancelId(null);
                            }}
                            className="rounded-md bg-red-700 px-3 py-1 text-[12px] font-bold text-white hover:bg-red-800 cursor-pointer"
                          >
                            Yes, Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmCancelId(null)}
                            className="rounded-md border border-slate-200 bg-white px-3 py-1 text-[12px] font-semibold text-slate-600 cursor-pointer"
                          >
                            Keep Trip
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Action Bar */}
                    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {(booking.status === 'Driver Assigned' ||
                          booking.status === 'On the Way') && (
                          <>
                            <button
                              type="button"
                              onClick={() => onTrackTrip(booking.id)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#facc15] px-3 text-[12px] font-bold text-[#0b1428] hover:bg-[#eab308] cursor-pointer"
                            >
                              <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Live Track</span>
                            </button>
                            <a
                              href={CONTACT_INFO.phoneHref}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-[12px] font-semibold text-[#0b1428] hover:bg-slate-50"
                            >
                              <Phone className="h-3.5 w-3.5 text-[#ca8a04]" aria-hidden="true" />
                              <span>Call Driver</span>
                            </a>
                          </>
                        )}

                        <a
                          href={buildBookingWhatsAppUrl(booking)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#16a34a] px-3 text-[12px] font-semibold text-white hover:bg-[#15803d]"
                        >
                          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>WhatsApp</span>
                        </a>

                        {isUpcoming && (
                          <button
                            type="button"
                            onClick={() => handleAdvanceStatus(booking)}
                            className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-[12px] font-semibold text-[#0b1428] hover:bg-slate-100 cursor-pointer"
                          >
                            Advance Status
                          </button>
                        )}
                      </div>

                      {isUpcoming && (
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => startEditing(booking)}
                            className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#0b1428] hover:text-[#b45309] cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Modify</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setConfirmCancelId(booking.id);
                            }}
                            className="inline-flex items-center gap-1 text-[12px] font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Cancel</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
