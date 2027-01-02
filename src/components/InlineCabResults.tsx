import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  Database,
  Info,
  Loader2,
  Mail,
  MessageCircle,
  Moon,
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
import { clearAccessToken, getAccessToken } from '../services/firebase';
import {
  saveBookingToFirestore,
  updateBookingEmailStatusInFirestore,
} from '../services/firestoreBookings';
import {
  GmailAuthError,
  isValidEmailAddress,
  sendBookingSummaryEmail,
} from '../services/gmailService';
import {
  type BookingDraft,
  type BookingRecord,
  type TravellerEntry,
  type TripStatus,
} from '../types/travel';
import { GoogleSignInButton } from './GoogleSignInButton';

interface InlineCabResultsProps {
  draft: BookingDraft;
  isSearching: boolean;
  searchVersion: number;
  preselectedVehicleId?: string;
  authUser: User | null;
  hasGmailToken: boolean;
  isSigningIn: boolean;
  onGoogleSignIn: () => Promise<{ user: User; accessToken: string } | null>;
  onClose: () => void;
  onBookingConfirmed: (booking: BookingRecord) => void;
  onBookingUpdated: (booking: BookingRecord) => void;
  onStatusChange: (bookingId: string, status: TripStatus) => void;
  onOpenTracker?: (bookingId: string) => void;
}

interface PendingConfirmPayload {
  primaryName: string;
  primaryAge: string;
  primaryPhone: string;
  clientEmail: string;
  normalizedTravellers: TravellerEntry[];
  shouldSendEmail: boolean;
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
  authUser,
  hasGmailToken,
  isSigningIn,
  onGoogleSignIn,
  onClose,
  onBookingConfirmed,
  onBookingUpdated,
  onStatusChange,
}: InlineCabResultsProps) {
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(
    preselectedVehicleId || 'sedan'
  );
  const [passengerCount, setPassengerCount] = useState<number>(1);
  const [travellers, setTravellers] = useState<TravellerEntry[]>([
    { name: '', age: '', phone: '' },
  ]);
  const [clientEmail, setClientEmail] = useState<string>(authUser?.email ?? '');
  const [sendEmailOnConfirm, setSendEmailOnConfirm] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSendingPostEmail, setIsSendingPostEmail] = useState(false);
  const [error, setError] = useState('');
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmPayload | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingRecord | null>(null);
  const [postBookingEmailInput, setPostBookingEmailInput] = useState('');
  const [cloudNotice, setCloudNotice] = useState<{
    state: 'idle' | 'saving' | 'saved' | 'error' | 'local';
    message?: string;
  }>({ state: 'idle' });
  const [emailNotice, setEmailNotice] = useState<{
    state: 'idle' | 'sending' | 'sent' | 'error' | 'needs-auth';
    recipient?: string;
    message?: string;
  }>({ state: 'idle' });
  const [autoDispatchTriggered, setAutoDispatchTriggered] = useState(false);

  const cabOptions = useMemo(() => buildCabSearchOptions(draft), [draft]);

  // Pre-fill client email from signed-in Google account when empty
  useEffect(() => {
    if (authUser?.email && !clientEmail.trim()) {
      setClientEmail(authUser.email);
    }
  }, [authUser?.email, clientEmail]);

  // Reset confirmation view whenever user clicks "Search Cabs" again
  useEffect(() => {
    setConfirmedBooking(null);
    setPendingConfirm(null);
    setAutoDispatchTriggered(false);
    setCloudNotice({ state: 'idle' });
    setEmailNotice({ state: 'idle' });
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

  const finalizeBooking = async (
    payload: PendingConfirmPayload,
    explicitUser?: User | null,
    explicitToken?: string | null
  ) => {
    setIsSubmitting(true);
    setPendingConfirm(null);
    const activeUser = explicitUser ?? authUser;
    const activeToken = explicitToken ?? getAccessToken();

    try {
      const targetEmail = payload.clientEmail.trim();
      const willAttemptEmail =
        payload.shouldSendEmail && Boolean(targetEmail) && Boolean(activeToken);

      // Save synchronously inside gesture so new-tab WhatsApp dispatch isn't blocked
      const initialRecord = createBookingRecordSync(
        draft,
        selectedOption.vehicle,
        selectedOption.fare,
        {
          name: payload.primaryName,
          age: payload.primaryAge || undefined,
          phone: payload.primaryPhone,
          email: targetEmail || undefined,
          pickupAddress: draft.pickup,
        },
        passengerCount,
        payload.normalizedTravellers
      );

      let workingRecord: BookingRecord = {
        ...initialRecord,
        emailStatus: willAttemptEmail ? 'pending' : 'skipped',
        emailRecipient: targetEmail || undefined,
      };

      const whatsappUrl = buildBookingWhatsAppUrl(workingRecord);
      const launched = triggerWhatsAppNewTab(whatsappUrl);
      setAutoDispatchTriggered(launched);

      onBookingConfirmed(workingRecord);
      setConfirmedBooking(workingRecord);
      setPostBookingEmailInput(targetEmail);
      setTravellers(
        Array.from({ length: passengerCount }, () => ({ name: '', age: '', phone: '' }))
      );

      // 1. Persist customer booking securely in Cloud Firestore when signed in
      if (activeUser && activeUser.emailVerified) {
        setCloudNotice({ state: 'saving' });
        try {
          workingRecord = await saveBookingToFirestore(
            workingRecord,
            activeUser,
            willAttemptEmail ? 'pending' : 'skipped',
            targetEmail || undefined
          );
          setCloudNotice({
            state: 'saved',
            message: 'Securely recorded in cloud database',
          });
          setConfirmedBooking(workingRecord);
          onBookingUpdated(workingRecord);
        } catch (err) {
          console.error('Cloud booking save failed:', err);
          setCloudNotice({
            state: 'error',
            message:
              'Saved on this device, but cloud sync failed. You can retry after signing in.',
          });
        }
      } else {
        setCloudNotice({
          state: 'local',
          message: 'Saved locally — sign in with Google to record externally in the cloud.',
        });
      }

      // 2. Automatically dispatch detailed booking summary email via Gmail API
      if (payload.shouldSendEmail && targetEmail) {
        if (!activeToken) {
          setEmailNotice({
            state: 'needs-auth',
            recipient: targetEmail,
            message:
              'Connect Google with Gmail permission to send the detailed summary email.',
          });
          workingRecord = {
            ...workingRecord,
            emailStatus: 'skipped',
            emailRecipient: targetEmail,
          };
          setConfirmedBooking(workingRecord);
          onBookingUpdated(workingRecord);
        } else {
          setEmailNotice({ state: 'sending', recipient: targetEmail });
          try {
            const { messageId } = await sendBookingSummaryEmail({
              booking: workingRecord,
              recipientEmail: targetEmail,
              accessToken: activeToken,
            });
            workingRecord = {
              ...workingRecord,
              emailStatus: 'sent',
              emailRecipient: targetEmail,
              emailMessageId: messageId,
              emailError: undefined,
            };
            setEmailNotice({
              state: 'sent',
              recipient: targetEmail,
              message: `Booking summary email sent to ${targetEmail}`,
            });
            setConfirmedBooking(workingRecord);
            onBookingUpdated(workingRecord);
            if (workingRecord.syncedToCloud && activeUser) {
              try {
                await updateBookingEmailStatusInFirestore(workingRecord.id, 'sent', {
                  emailRecipient: targetEmail,
                  emailMessageId: messageId,
                });
              } catch (syncErr) {
                console.error('Failed to update email status in Firestore:', syncErr);
              }
            }
          } catch (err) {
            if (err instanceof GmailAuthError) {
              clearAccessToken();
              setEmailNotice({
                state: 'needs-auth',
                recipient: targetEmail,
                message: err.message,
              });
            } else {
              const message =
                err instanceof Error ? err.message : 'Unable to send booking summary email.';
              setEmailNotice({
                state: 'error',
                recipient: targetEmail,
                message,
              });
            }
            workingRecord = {
              ...workingRecord,
              emailStatus: 'failed',
              emailRecipient: targetEmail,
              emailError: err instanceof Error ? err.message : 'Send failed',
            };
            setConfirmedBooking(workingRecord);
            onBookingUpdated(workingRecord);
            if (workingRecord.syncedToCloud && activeUser) {
              try {
                await updateBookingEmailStatusInFirestore(workingRecord.id, 'failed', {
                  emailRecipient: targetEmail,
                });
              } catch (syncErr) {
                console.error('Failed to update email failure status in Firestore:', syncErr);
              }
            }
          }
        }
      } else {
        setEmailNotice({ state: 'idle' });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmCab = (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const primary = travellers[0] ?? { name: '', age: '', phone: '' };
    const primaryName = (primary.name ?? '').trim();
    const primaryAge = (primary.age ?? '').trim();
    const primaryPhoneRaw = (primary.phone ?? '').trim();
    const trimmedEmail = clientEmail.trim();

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

    if (trimmedEmail && !isValidEmailAddress(trimmedEmail)) {
      setError('Please enter a valid client email address (e.g. name@example.com).');
      return;
    }

    if (sendEmailOnConfirm && hasGmailToken && !trimmedEmail) {
      setError(
        'Please enter a client email address to receive the booking summary email, or uncheck email confirmation.'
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
          setError(
            `Enter a valid 10-digit mobile number for Passenger ${i + 1}, or leave blank.`
          );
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

    const payload: PendingConfirmPayload = {
      primaryName,
      primaryAge,
      primaryPhone: phoneCheck.normalized,
      clientEmail: trimmedEmail,
      normalizedTravellers,
      shouldSendEmail: sendEmailOnConfirm && Boolean(trimmedEmail),
    };

    // Show explicit user confirmation before sending email via Gmail on the user's behalf
    if (payload.shouldSendEmail && hasGmailToken && authUser) {
      setPendingConfirm(payload);
      return;
    }

    void finalizeBooking(payload);
  };

  const handleSyncAndSendEmail = async () => {
    if (!confirmedBooking) return;
    const recipient = (postBookingEmailInput || confirmedBooking.passenger.email || '').trim();
    if (!isValidEmailAddress(recipient)) {
      setEmailNotice({
        state: 'error',
        message: 'Enter a valid client email address before sending the summary.',
      });
      return;
    }

    setIsSendingPostEmail(true);
    try {
      let activeUser = authUser;
      let activeToken = getAccessToken();

      if (!activeUser || !activeToken) {
        const signedIn = await onGoogleSignIn();
        if (!signedIn) {
          setEmailNotice({
            state: 'needs-auth',
            recipient,
            message: 'Sign-in was cancelled. Connect Google to send the booking summary email.',
          });
          return;
        }
        activeUser = signedIn.user;
        activeToken = signedIn.accessToken;
      }

      let updated: BookingRecord = {
        ...confirmedBooking,
        passenger: { ...confirmedBooking.passenger, email: recipient },
        emailRecipient: recipient,
      };

      if (!updated.syncedToCloud && activeUser.emailVerified) {
        setCloudNotice({ state: 'saving' });
        try {
          updated = await saveBookingToFirestore(updated, activeUser, 'pending', recipient);
          setCloudNotice({
            state: 'saved',
            message: 'Securely recorded in cloud database',
          });
          setConfirmedBooking(updated);
          onBookingUpdated(updated);
        } catch (err) {
          console.error('Cloud booking sync failed:', err);
          setCloudNotice({
            state: 'error',
            message: 'Could not sync to cloud database right now.',
          });
        }
      }

      setEmailNotice({ state: 'sending', recipient });
      const { messageId } = await sendBookingSummaryEmail({
        booking: updated,
        recipientEmail: recipient,
        accessToken: activeToken,
      });

      updated = {
        ...updated,
        emailStatus: 'sent',
        emailRecipient: recipient,
        emailMessageId: messageId,
        emailError: undefined,
      };
      setConfirmedBooking(updated);
      onBookingUpdated(updated);
      setEmailNotice({
        state: 'sent',
        recipient,
        message: `Booking summary email sent to ${recipient}`,
      });

      if (updated.syncedToCloud) {
        try {
          await updateBookingEmailStatusInFirestore(updated.id, 'sent', {
            emailRecipient: recipient,
            emailMessageId: messageId,
          });
        } catch (syncErr) {
          console.error('Failed to update email status in Firestore:', syncErr);
        }
      }
    } catch (err) {
      if (err instanceof GmailAuthError) {
        clearAccessToken();
        setEmailNotice({
          state: 'needs-auth',
          recipient,
          message: err.message,
        });
      } else {
        setEmailNotice({
          state: 'error',
          recipient,
          message: err instanceof Error ? err.message : 'Unable to send email right now.',
        });
      }
    } finally {
      setIsSendingPostEmail(false);
    }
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
                  Successfully Sent Request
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

          {/* External Cloud Record & Email Summary Delivery Status */}
          <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
            <div
              className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-[12.5px] ${
                cloudNotice.state === 'saved'
                  ? 'border-emerald-200 bg-white text-emerald-800'
                  : cloudNotice.state === 'error'
                    ? 'border-red-200 bg-red-50/70 text-red-800'
                    : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              {cloudNotice.state === 'saving' ? (
                <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-[#0b1428]" />
              ) : cloudNotice.state === 'saved' ? (
                <Database className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : cloudNotice.state === 'error' ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              ) : (
                <Database className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              )}
              <div className="min-w-0">
                <div className="font-bold text-[#0b1428]">
                  {cloudNotice.state === 'saving'
                    ? 'Recording booking securely...'
                    : cloudNotice.state === 'saved'
                      ? 'Recorded in Cloud Database'
                      : cloudNotice.state === 'error'
                        ? 'Cloud Sync Needs Retry'
                        : 'Saved Locally on This Device'}
                </div>
                <div className="text-[12px] text-slate-600">
                  {cloudNotice.message ||
                    'Sign in with Google to securely store customer booking records externally.'}
                </div>
              </div>
            </div>

            <div
              className={`flex flex-col gap-2 rounded-xl border px-3.5 py-3 text-[12.5px] ${
                emailNotice.state === 'sent'
                  ? 'border-emerald-200 bg-white text-emerald-800'
                  : emailNotice.state === 'error'
                    ? 'border-red-200 bg-red-50/70 text-red-800'
                    : emailNotice.state === 'needs-auth'
                      ? 'border-amber-200 bg-amber-50/80 text-amber-900'
                      : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {emailNotice.state === 'sending' ? (
                  <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-[#0b1428]" />
                ) : emailNotice.state === 'sent' ? (
                  <Mail className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : emailNotice.state === 'error' ? (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                ) : (
                  <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#b45309]" />
                )}
                <div className="min-w-0">
                  <div className="font-bold text-[#0b1428]">
                    {emailNotice.state === 'sending'
                      ? 'Sending Booking Summary Email...'
                      : emailNotice.state === 'sent'
                        ? 'Booking Summary Email Sent'
                        : emailNotice.state === 'error'
                          ? 'Email Delivery Failed'
                          : 'Send Booking Summary Email'}
                  </div>
                  <div className="text-[12px] text-slate-600 break-words">
                    {emailNotice.state === 'sending'
                      ? `Delivering detailed trip summary to ${emailNotice.recipient}...`
                      : emailNotice.state === 'sent'
                        ? `Detailed summary delivered to ${emailNotice.recipient}.`
                        : emailNotice.message ||
                          'Enter a client email and connect Google to send the summary via Gmail.'}
                  </div>
                </div>
              </div>

              {emailNotice.state !== 'sent' && emailNotice.state !== 'sending' && (
                <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                  <input
                    type="email"
                    value={postBookingEmailInput}
                    onChange={(e) => setPostBookingEmailInput(e.target.value)}
                    placeholder="client@example.com"
                    aria-label="Client email address for booking summary"
                    className="h-9 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-[12.5px] text-[#0b1428] focus:border-[#0b1428] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={isSendingPostEmail || isSigningIn}
                    onClick={handleSyncAndSendEmail}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#0b1428] px-3.5 text-[12px] font-bold text-white hover:bg-[#13203d] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    <Mail className="h-3.5 w-3.5 text-[#facc15]" aria-hidden="true" />
                    <span>
                      {isSendingPostEmail
                        ? 'Sending...'
                        : hasGmailToken
                          ? 'Send Summary Email'
                          : 'Connect Google & Send'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 text-[13px] sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="text-[10.5px] font-bold text-slate-400 uppercase">
                Vehicle Details
              </div>
              <div className="mt-0.5 font-semibold text-[#0b1428]">
                {confirmedBooking.vehicle.name}
              </div>
              <div className="text-[12px] text-slate-500">
                {confirmedBooking.vehicle.models}
              </div>
              <div className="text-[11.5px] text-slate-500 tabular-nums">
                {confirmedBooking.passengerCount}{' '}
                {confirmedBooking.passengerCount === 1 ? 'Rider' : 'Riders'} (Max{' '}
                {confirmedBooking.vehicle.seats} seats)
              </div>
            </div>
            <div>
              <div className="text-[10.5px] font-bold text-slate-400 uppercase">Route &amp; Time</div>
              <div className="mt-0.5 font-semibold text-[#0b1428]">
                {confirmedBooking.pickup} →{' '}
                {confirmedBooking.tripType === 'local'
                  ? confirmedBooking.localPackage || confirmedBooking.drop
                  : confirmedBooking.drop}
              </div>
              <div className="text-[12px] text-slate-500 tabular-nums">
                {confirmedBooking.pickupDate}
                {confirmedBooking.returnDate ? ` → ${confirmedBooking.returnDate}` : ''} at{' '}
                {confirmedBooking.pickupTime}
              </div>
              <div className="text-[11.5px] text-slate-500 tabular-nums">
                {confirmedBooking.fareBreakdown.distanceKm} km · {confirmedBooking.duration}
              </div>
            </div>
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
              {confirmedBooking.passenger.email && (
                <div className="text-[11.5px] text-slate-500 break-all">
                  {confirmedBooking.passenger.email}
                </div>
              )}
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
              <div className="text-[10.5px] font-bold text-slate-400 uppercase">Fare Breakdown</div>
              <div className="mt-0.5 space-y-0.5 text-[12px] tabular-nums">
                <div className="flex justify-between gap-2 text-slate-600">
                  <span>Base fare</span>
                  <span className="font-semibold text-[#0b1428]">
                    {formatINR(confirmedBooking.fareBreakdown.baseFare)}
                  </span>
                </div>
                {confirmedBooking.fareBreakdown.driverBatta > 0 && (
                  <div className="flex justify-between gap-2 text-slate-600">
                    <span>Driver batta</span>
                    <span className="font-semibold text-[#0b1428]">
                      {formatINR(confirmedBooking.fareBreakdown.driverBatta)}
                    </span>
                  </div>
                )}
                {confirmedBooking.fareBreakdown.nightCharge > 0 && (
                  <div className="flex justify-between gap-2 text-amber-800">
                    <span>Night charge</span>
                    <span className="font-semibold">
                      {formatINR(confirmedBooking.fareBreakdown.nightCharge)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-2 border-t border-slate-100 pt-1 text-[13px] font-extrabold text-[#0b1428]">
                  <span>Total</span>
                  <span>{formatINR(confirmedBooking.fareBreakdown.totalFare)}</span>
                </div>
              </div>
              <div className="mt-1 text-[11.5px] text-slate-500">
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

            {/* Dynamic per-passenger detail blocks + Client Email for Summary Dispatch */}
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

                    <div
                      className={`grid grid-cols-1 gap-3 ${
                        isPrimary
                          ? 'sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_86px_minmax(0,1.15fr)_minmax(0,1.5fr)]'
                          : 'sm:grid-cols-[minmax(0,1.5fr)_100px_minmax(0,1.25fr)]'
                      }`}
                    >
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

                      {isPrimary && (
                        <div>
                          <label
                            htmlFor="passenger-1-email"
                            className="mb-1 block text-[10.5px] font-bold tracking-[0.06em] text-slate-500 uppercase"
                          >
                            Client Email{sendEmailOnConfirm && hasGmailToken ? ' *' : ''}
                          </label>
                          <input
                            id="passenger-1-email"
                            type="email"
                            value={clientEmail}
                            onChange={(e) => {
                              setError('');
                              setClientEmail(e.target.value);
                            }}
                            placeholder="client@example.com"
                            className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/40 px-3 text-[13.5px] font-medium text-[#0b1428] placeholder:text-slate-400 focus:border-[#0b1428] focus:bg-white focus:outline-none"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Email Confirmation & Cloud Record Strip */}
            <div className="mt-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3">
              {authUser && hasGmailToken ? (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <label className="flex cursor-pointer items-start gap-2.5 text-[12.5px] text-slate-700">
                    <input
                      type="checkbox"
                      checked={sendEmailOnConfirm}
                      onChange={(e) => setSendEmailOnConfirm(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#0b1428]"
                    />
                    <span>
                      Send detailed booking summary email to{' '}
                      <strong className="text-[#0b1428]">
                        {clientEmail.trim() || 'client email'}
                      </strong>{' '}
                      via <strong className="text-[#0b1428]">{authUser.email}</strong>
                    </span>
                  </label>
                  <span className="inline-flex shrink-0 items-center gap-1.5 text-[11.5px] font-semibold text-emerald-700">
                    <Database className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Cloud backup active</span>
                  </span>
                </div>
              ) : (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2.5 text-[12.5px] text-slate-600">
                    <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#b45309]" aria-hidden="true" />
                    <span>
                      Connect Google to automatically email the booking summary via Gmail and
                      securely record customer bookings in the cloud database.
                    </span>
                  </div>
                  <GoogleSignInButton
                    onClick={() => void onGoogleSignIn()}
                    isLoading={isSigningIn}
                    label="Connect Google"
                    className="h-9 shrink-0 px-3.5 text-[12.5px]"
                  />
                </div>
              )}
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
                    ? 'Sending Request...'
                    : `Send Request · ${formatINR(selectedOption.fare.totalFare)}`}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Explicit Confirmation Modal before sending Gmail summary on user's behalf */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#070d1b]/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-email-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPendingConfirm(null);
          }}
        >
          <div className="animate-modal-pop w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold tracking-[0.1em] text-[#b45309] uppercase">
                  Confirm Booking &amp; Email
                </p>
                <h4
                  id="confirm-email-title"
                  className="font-display mt-0.5 text-[18px] font-extrabold text-[#0b1428]"
                >
                  Send Booking Summary Email?
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                aria-label="Cancel confirmation"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2.5 text-[13px] leading-relaxed text-slate-600">
              Confirming will save this booking securely in your cloud account and send a
              detailed booking summary email through your connected Gmail account:
            </p>

            <div className="mt-3.5 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-[12.5px]">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">To</span>
                <span className="font-semibold text-[#0b1428] break-all">
                  {pendingConfirm.clientEmail}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">From</span>
                <span className="font-medium text-slate-700 break-all">
                  {authUser?.email}
                </span>
              </div>
              <div className="flex justify-between gap-2 border-t border-slate-200/70 pt-2">
                <span className="text-slate-500">Route</span>
                <span className="font-semibold text-[#0b1428] text-right">
                  {draft.pickup} → {draft.tripType === 'local' ? draft.localPackage : draft.drop}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Vehicle</span>
                <span className="font-semibold text-[#0b1428]">
                  {selectedOption.vehicle.name}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Total Fare</span>
                <span className="font-extrabold text-[#0b1428] tabular-nums">
                  {formatINR(selectedOption.fare.totalFare)}
                </span>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-[13px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void finalizeBooking(pendingConfirm)}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#facc15] px-5 text-[13px] font-bold text-[#0b1428] hover:bg-[#eab308] cursor-pointer"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                <span>Confirm &amp; Send Email</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
