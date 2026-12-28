import { useState } from 'react';
import { ArrowRight, Compass } from 'lucide-react';
import { POPULAR_PLACES } from '../data/travelData';
import { formatINR } from '../services/fareEngine';
import type { PopularPlace } from '../types/travel';
import { Reveal } from './Reveal';

interface PopularPlacesSectionProps {
  onBookPlace: (place: PopularPlace) => void;
}

export function PopularPlacesSection({ onBookPlace }: PopularPlacesSectionProps) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  return (
    <section id="places" className="bg-[#f4f6f9] py-16 sm:py-20">
      <div className="mx-auto max-w-[1680px] px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-16">
        <Reveal className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-[11px] font-bold tracking-[0.14em] text-[#b45309] uppercase">
              Popular Places
            </p>
            <h2 className="font-display mt-2 text-[clamp(1.75rem,3vw,2.35rem)] font-extrabold tracking-tight text-[#0b1428] [text-wrap:balance]">
              Weekend getaways &amp; temple circuits.
            </h2>
          </div>
          <p className="max-w-md text-[14.5px] leading-relaxed text-slate-600">
            Scenic coastal highways, misty hill stations, and heritage destinations across
            South India—available for one-way drops or relaxed round trips.
          </p>
        </Reveal>

        <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {POPULAR_PLACES.map((place, idx) => {
            const headerClass =
              place.theme === 'coast'
                ? 'route-card-header-coast'
                : place.theme === 'hill'
                  ? 'route-card-header-hill'
                  : 'route-card-header';
            const imgFailed = failedImages[place.id];

            return (
              <Reveal key={place.id} delayMs={Math.min(idx, 5) * 60}>
                <article className="group flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_6px_22px_-14px_rgba(11,20,40,0.12)] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1 hover:border-slate-300 hover:shadow-[0_18px_36px_-16px_rgba(11,20,40,0.2)]">
                  <div>
                    <div className={`${headerClass} relative flex h-44 flex-col justify-between overflow-hidden p-4`}>
                      {!imgFailed && (
                        <img
                          src={place.image}
                          alt={`${place.name}, ${place.state}`}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [place.id]: true }))
                          }
                          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105"
                        />
                      )}
                      <div
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070d1b]/90 via-[#0b1428]/35 to-[#0b1428]/30"
                        aria-hidden="true"
                      />

                      <div className="relative z-10 flex items-center justify-between text-[11px] font-semibold">
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-0.5 text-[#0b1428] backdrop-blur-xs">
                          <Compass className="h-3 w-3 text-[#b45309]" aria-hidden="true" />
                          <span>{place.state}</span>
                        </span>
                        <span className="rounded-full bg-[#0b1428]/80 px-2.5 py-0.5 text-slate-100 backdrop-blur-xs">
                          Best: {place.bestSeason}
                        </span>
                      </div>

                      <div className="relative z-10">
                        <h3 className="font-display text-[22px] font-extrabold leading-tight text-white drop-shadow-xs">
                          {place.name}
                        </h3>
                        <p className="mt-0.5 text-[12px] font-medium text-slate-200 tabular-nums">
                          From {place.fromCity} · {place.distanceKm} km · {place.duration}
                        </p>
                      </div>
                    </div>

                    <div className="p-5 pb-4">
                      <p className="text-[14px] leading-relaxed text-slate-600">
                        {place.tagline}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3.5">
                    <div>
                      <div className="text-[10px] font-bold tracking-[0.08em] text-slate-400 uppercase">
                        Trips from
                      </div>
                      <div className="font-display text-[18px] font-extrabold text-[#0b1428] tabular-nums">
                        {formatINR(place.startingFare)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onBookPlace(place)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0b1428] px-4 text-[12.5px] font-semibold text-white transition-all duration-150 hover:bg-[#13203d] active:scale-97 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <span>Book Trip</span>
                      <ArrowRight
                        className="h-3.5 w-3.5 text-[#facc15] transition-transform duration-200 group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                </article>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
