import { Clock, Moon } from 'lucide-react';
import {
  HOUR_OPTIONS,
  MINUTE_OPTIONS,
  formatPickupTime,
  isNightTimeSlot,
  parsePickupTime,
  type TimePeriod,
} from '../services/fareEngine';

interface PickupTimePickerProps {
  idPrefix: string;
  value: string;
  onChange: (formattedTime: string) => void;
  label?: string;
  compact?: boolean;
  inlineRow?: boolean;
  showNightHint?: boolean;
}

export function PickupTimePicker({
  idPrefix,
  value,
  onChange,
  label = 'Pickup Time',
  compact = false,
  inlineRow = false,
  showNightHint = true,
}: PickupTimePickerProps) {
  const parts = parsePickupTime(value);
  const isNight = isNightTimeSlot(value);

  const handleHourChange = (hour: string) => {
    onChange(formatPickupTime({ ...parts, hour }));
  };

  const handleMinuteChange = (minute: string) => {
    onChange(formatPickupTime({ ...parts, minute }));
  };

  const handlePeriodChange = (period: TimePeriod) => {
    onChange(formatPickupTime({ ...parts, period }));
  };

  // Single horizontal aligned row matching PICKUP LOCATION / DROP LOCATION / PICKUP DATE / Search Cabs
  if (inlineRow) {
    return (
      <div className="min-w-0">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-[10.5px] font-bold tracking-[0.08em] text-slate-500 uppercase whitespace-nowrap">
            <span>{label}</span>
          </span>
          {showNightHint && isNight && (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-800 whitespace-nowrap">
              <Moon className="h-3 w-3" aria-hidden="true" />
              <span>Night</span>
            </span>
          )}
        </div>

        <div
          className="flex h-12 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 transition-colors focus-within:border-[#0b1428]"
          role="group"
          aria-label={label}
        >
          <Clock
            className="ml-0.5 h-4 w-4 shrink-0 text-slate-400"
            aria-hidden="true"
          />

          {/* Hours (01-12) */}
          <select
            id={`${idPrefix}-hour`}
            value={parts.hour}
            onChange={(e) => handleHourChange(e.target.value)}
            aria-label="Pickup hour (01 to 12)"
            title="Hours (01–12)"
            className="h-9 min-w-[46px] flex-1 rounded-lg bg-slate-50 px-1.5 text-center text-[13.5px] font-bold text-[#0b1428] tabular-nums focus:bg-slate-100 focus:outline-none cursor-pointer"
          >
            {HOUR_OPTIONS.map((hr) => (
              <option key={hr} value={hr}>
                {hr}
              </option>
            ))}
          </select>

          <span
            className="font-display text-sm font-extrabold text-slate-400 select-none"
            aria-hidden="true"
          >
            :
          </span>

          {/* Minutes (00-55, 5-min step) */}
          <select
            id={`${idPrefix}-minute`}
            value={parts.minute}
            onChange={(e) => handleMinuteChange(e.target.value)}
            aria-label="Pickup minutes (00 to 55)"
            title="Minutes (00–55)"
            className="h-9 min-w-[46px] flex-1 rounded-lg bg-slate-50 px-1.5 text-center text-[13.5px] font-bold text-[#0b1428] tabular-nums focus:bg-slate-100 focus:outline-none cursor-pointer"
          >
            {MINUTE_OPTIONS.map((min) => (
              <option key={min} value={min}>
                {min}
              </option>
            ))}
          </select>

          {/* AM / PM toggle */}
          <div
            className="ml-0.5 inline-flex h-9 shrink-0 items-center rounded-lg bg-slate-100 p-0.5"
            role="radiogroup"
            aria-label="AM or PM"
          >
            {(['AM', 'PM'] as TimePeriod[]).map((period) => {
              const active = parts.period === period;
              return (
                <button
                  key={period}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => handlePeriodChange(period)}
                  className={`flex h-full items-center justify-center rounded-md px-2 font-display text-[11px] font-bold transition-all duration-150 cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#0b1428] text-[#facc15] shadow-xs'
                      : 'text-slate-600 hover:text-[#0b1428]'
                  }`}
                >
                  {period}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const controlHeight = compact ? 'h-9' : 'h-11';
  const textSize = compact ? 'text-[12.5px]' : 'text-[13.5px]';

  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1 font-bold tracking-[0.08em] text-slate-500 uppercase ${
            compact ? 'text-[10px]' : 'text-[10.5px]'
          }`}
        >
          <Clock className="h-3 w-3 text-[#b45309]" aria-hidden="true" />
          <span>{label}</span>
        </span>
        {showNightHint && isNight && (
          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-amber-800 whitespace-nowrap">
            <Moon className="h-3 w-3" aria-hidden="true" />
            <span>Night rate</span>
          </span>
        )}
      </div>

      <div
        className="flex flex-wrap items-end gap-2 sm:flex-nowrap"
        role="group"
        aria-label={label}
      >
        <div className="flex min-w-[68px] flex-1 flex-col">
          <label
            htmlFor={`${idPrefix}-hour`}
            className="mb-1 text-[9.5px] font-bold tracking-[0.08em] text-slate-400 uppercase"
          >
            Hours
          </label>
          <select
            id={`${idPrefix}-hour`}
            value={parts.hour}
            onChange={(e) => handleHourChange(e.target.value)}
            aria-label="Pickup hour"
            className={`${controlHeight} ${textSize} w-full rounded-lg border border-slate-200 bg-white px-2.5 font-bold text-[#0b1428] tabular-nums transition-colors focus:border-[#0b1428] focus:outline-none cursor-pointer`}
          >
            {HOUR_OPTIONS.map((hr) => (
              <option key={hr} value={hr}>
                {hr}
              </option>
            ))}
          </select>
        </div>

        <span
          className={`flex ${controlHeight} items-center font-display text-lg font-extrabold text-slate-300 select-none`}
          aria-hidden="true"
        >
          :
        </span>

        <div className="flex min-w-[68px] flex-1 flex-col">
          <label
            htmlFor={`${idPrefix}-minute`}
            className="mb-1 text-[9.5px] font-bold tracking-[0.08em] text-slate-400 uppercase"
          >
            Minutes
          </label>
          <select
            id={`${idPrefix}-minute`}
            value={parts.minute}
            onChange={(e) => handleMinuteChange(e.target.value)}
            aria-label="Pickup minutes"
            className={`${controlHeight} ${textSize} w-full rounded-lg border border-slate-200 bg-white px-2.5 font-bold text-[#0b1428] tabular-nums transition-colors focus:border-[#0b1428] focus:outline-none cursor-pointer`}
          >
            {MINUTE_OPTIONS.map((min) => (
              <option key={min} value={min}>
                {min}
              </option>
            ))}
          </select>
        </div>

        <div className="flex shrink-0 flex-col">
          <span className="mb-1 text-[9.5px] font-bold tracking-[0.08em] text-slate-400 uppercase">
            AM / PM
          </span>
          <div
            className={`${controlHeight} inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1`}
            role="radiogroup"
            aria-label="AM or PM"
          >
            {(['AM', 'PM'] as TimePeriod[]).map((period) => {
              const active = parts.period === period;
              return (
                <button
                  key={period}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => handlePeriodChange(period)}
                  className={`flex h-full min-w-[42px] items-center justify-center rounded-md px-2.5 font-display font-bold transition-all duration-150 cursor-pointer whitespace-nowrap ${
                    compact ? 'text-[11px]' : 'text-[12px]'
                  } ${
                    active
                      ? 'bg-[#0b1428] text-[#facc15] shadow-xs'
                      : 'text-slate-600 hover:text-[#0b1428]'
                  }`}
                >
                  {period}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
