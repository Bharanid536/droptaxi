import { useEffect } from 'react';
import { X } from 'lucide-react';
import { CONTACT_INFO } from '../data/travelData';

interface LegalModalProps {
  doc: 'privacy' | 'terms' | null;
  onClose: () => void;
}

export function LegalModal({ doc, onClose }: LegalModalProps) {
  useEffect(() => {
    if (!doc) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [doc, onClose]);

  if (!doc) return null;

  const isPrivacy = doc === 'privacy';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#070d1b]/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-pop max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 id="legal-modal-title" className="font-display text-[18px] font-extrabold text-[#0b1428]">
            {isPrivacy ? 'Privacy Policy' : 'Terms & Conditions'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal dialog"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-6 text-[14px] leading-relaxed text-slate-600">
          {isPrivacy ? (
            <>
              <p>
                Avighna Travels collects only the details needed to confirm and coordinate your
                cab booking—such as passenger name, mobile number, pickup landmark, and trip
                schedule.
              </p>
              <p>
                In this browser preview, saved bookings and sign-in information are stored
                locally on your device and are never shared with third-party advertisers.
              </p>
              <p>
                For booking privacy requests or data removal, contact our office at{' '}
                <a href={CONTACT_INFO.emailHref} className="font-semibold text-[#0b1428] underline">
                  {CONTACT_INFO.email}
                </a>
                .
              </p>
            </>
          ) : (
            <>
              <p>
                One-way intercity fares cover vehicle rental, fuel, and driver allowance for the
                quoted route distance. Highway tolls, airport parking fees, and interstate
                permits are payable at actual receipts.
              </p>
              <p>
                Cancellations made at least 4 hours prior to the scheduled pickup incur no
                cancellation fee. For airport pickups, please share accurate flight timing so
                our driver can adjust dispatch for delays.
              </p>
              <p>
                Final vehicle availability is confirmed by our 24/7 dispatch desk at{' '}
                <a href={CONTACT_INFO.phoneHref} className="font-semibold text-[#0b1428] underline tabular-nums">
                  {CONTACT_INFO.phoneDisplay}
                </a>
                .
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
