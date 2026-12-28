import { Check, XCircle } from 'lucide-react';
import { TRIP_STATUS_STEPS, type TripStatus } from '../types/travel';

interface TripStatusTrackerProps {
  status: TripStatus;
  compact?: boolean;
}

export function TripStatusTracker({ status, compact = false }: TripStatusTrackerProps) {
  if (status === 'Cancelled') {
    return (
      <div className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-1.5 text-[12px] font-semibold text-red-700">
        <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Trip Cancelled</span>
      </div>
    );
  }

  const activeIndex = TRIP_STATUS_STEPS.indexOf(status);

  return (
    <div className={compact ? 'py-1' : 'py-2'}>
      <ol className="flex items-center justify-between gap-1" aria-label="Trip status">
        {TRIP_STATUS_STEPS.map((step, idx) => {
          const isCompleted = idx < activeIndex;
          const isCurrent = idx === activeIndex;
          return (
            <li
              key={step}
              className="relative flex flex-1 flex-col items-center text-center"
            >
              {/* Connecting line */}
              {idx > 0 && (
                <span
                  aria-hidden="true"
                  className={`absolute right-1/2 top-3 -z-0 h-[2px] w-full -translate-y-1/2 transition-colors duration-300 ${
                    idx <= activeIndex ? 'bg-[#eab308]' : 'bg-slate-200'
                  }`}
                />
              )}
              <span
                className={`relative z-10 flex h-6 w-6 items-center justify-center rounded-full text-[10.5px] font-bold transition-all duration-300 ${
                  isCompleted
                    ? 'bg-[#0b1428] text-[#facc15]'
                    : isCurrent
                      ? 'bg-[#facc15] text-[#0b1428] ring-4 ring-[#fef08a]/70'
                      : 'border border-slate-200 bg-white text-slate-400'
                }`}
              >
                {isCompleted ? <Check className="h-3.5 w-3.5 stroke-[2.5]" /> : idx + 1}
              </span>
              <span
                className={`mt-1.5 leading-tight ${
                  compact ? 'text-[10px]' : 'text-[11px]'
                } ${
                  isCurrent
                    ? 'font-bold text-[#0b1428]'
                    : isCompleted
                      ? 'font-semibold text-slate-700'
                      : 'font-medium text-slate-400'
                }`}
              >
                {step}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
