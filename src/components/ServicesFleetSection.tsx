import { useState } from 'react';
import { ArrowRight, Briefcase, Check, Snowflake, Users } from 'lucide-react';
import { getVehiclePricing } from '../config/fleetPricing';
import { FLEET, SERVICES } from '../data/travelData';
import { formatINR } from '../services/fareEngine';
import type { FleetVehicle, TripType } from '../types/travel';
import { Reveal } from './Reveal';

interface ServicesFleetSectionProps {
  onSelectService: (tripType: TripType) => void;
  onSelectVehicle: (vehicle: FleetVehicle) => void;
}

export function ServicesFleetSection({
  onSelectService,
  onSelectVehicle,
}: ServicesFleetSectionProps) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  return (
    <section id="services" className="bg-white py-16 sm:py-20">
      <div className="mx-auto max-w-[1680px] px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-16">
        <Reveal className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-[11px] font-bold tracking-[0.14em] text-[#b45309] uppercase">
              Our Services
            </p>
            <h2 className="font-display mt-2 text-[clamp(1.75rem,3vw,2.35rem)] font-extrabold tracking-tight text-[#0b1428] [text-wrap:balance]">
              Every intercity &amp; airport ride, covered.
            </h2>
          </div>
          <p className="max-w-md text-[14.5px] leading-relaxed text-slate-600">
            Choose a service tailored to your schedule—single-direction highway drops,
            airport runs, multi-day family tours, or hourly city rentals.
          </p>
        </Reveal>

        {/* Asymmetric bento layout for 5 services */}
        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map((service, idx) => (
            <Reveal
              key={service.id}
              delayMs={Math.min(idx, 4) * 55}
              className={service.featured ? 'md:col-span-2 lg:col-span-2' : ''}
            >
              <article
                className={`group flex h-full flex-col justify-between rounded-2xl border p-6 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 ${
                  service.featured
                    ? 'border-[#0b1428] bg-[#0b1428] text-white hover:shadow-[0_18px_36px_-18px_rgba(11,20,40,0.45)]'
                    : 'border-slate-200 bg-[#f8fafc] text-[#0b1428] hover:border-slate-300 hover:shadow-[0_14px_30px_-18px_rgba(11,20,40,0.18)]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span
                      className={`font-display text-xs font-bold tracking-[0.12em] tabular-nums ${
                        service.featured ? 'text-[#facc15]' : 'text-[#b45309]'
                      }`}
                    >
                      {service.number}. {service.title.split(' ')[0].toUpperCase()}
                    </span>
                  </div>

                  <h3
                    className={`font-display mt-3 font-bold tracking-tight ${
                      service.featured ? 'text-2xl text-white' : 'text-[19px] text-[#0b1428]'
                    }`}
                  >
                    {service.title}
                  </h3>

                  <p
                    className={`mt-2.5 text-[14.5px] leading-relaxed ${
                      service.featured ? 'max-w-xl text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    {service.summary}
                  </p>

                  <ul
                    className={`mt-5 grid gap-2 text-[13px] ${
                      service.featured ? 'sm:grid-cols-3 text-slate-200' : 'text-slate-600'
                    }`}
                  >
                    {service.highlights.map((point) => (
                      <li key={point} className="inline-flex items-start gap-2">
                        <Check
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                            service.featured ? 'text-[#facc15]' : 'text-[#ca8a04]'
                          }`}
                          aria-hidden="true"
                        />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 pt-4 border-t border-current/10">
                  <button
                    type="button"
                    onClick={() => {
                      if (service.id === 'outstation') {
                        document.getElementById('routes')?.scrollIntoView({ behavior: 'smooth' });
                      } else {
                        onSelectService(service.tripType);
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 text-[13.5px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      service.featured
                        ? 'text-[#facc15] hover:text-[#fde047]'
                        : 'text-[#0b1428] hover:text-[#b45309]'
                    }`}
                  >
                    <span>{service.actionLabel}</span>
                    <ArrowRight
                      className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </article>
            </Reveal>
          ))}
        </div>

        {/* Fleet strip */}
        <div className="mt-16 border-t border-slate-200 pt-14">
          <Reveal className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-bold tracking-[0.14em] text-[#b45309] uppercase">
                Our Fleet
              </p>
              <h3 className="font-display mt-1.5 text-[clamp(1.45rem,2.4vw,1.9rem)] font-extrabold tracking-tight text-[#0b1428]">
                Well-maintained AC cabs for every group size.
              </h3>
            </div>
            <p className="text-[13px] text-slate-500">
              Tolls, parking &amp; interstate permits billed at actuals.
            </p>
          </Reveal>

          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {FLEET.map((car, idx) => {
              const pricing = getVehiclePricing(car.id);
              return (
              <Reveal key={car.id} delayMs={idx * 65}>
                <article className="group flex h-full flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1 hover:border-slate-300 hover:shadow-[0_14px_30px_-18px_rgba(11,20,40,0.18)]">
                  <div>
                    <div className="text-[11.5px] font-semibold text-slate-500">
                      {car.category}
                    </div>
                    <h4 className="font-display mt-1 text-[18px] font-extrabold text-[#0b1428]">
                      {car.name}
                    </h4>
                    <p className="mt-0.5 text-[13px] text-slate-500">{car.models}</p>

                    {/* Realistic studio vehicle photography */}
                    <div className="relative my-4 aspect-[16/10] w-full overflow-hidden rounded-xl border border-slate-200/80 bg-gradient-to-b from-[#eef2f6] via-[#f8fafc] to-[#e2e8f0]/80 shadow-[0_8px_18px_-12px_rgba(11,20,40,0.3)]">
                      {failedImages[car.id] ? (
                        <div className="flex h-full w-full items-center justify-center">
                          <svg
                            viewBox="0 0 180 64"
                            className="h-12 w-32 text-[#0b1428] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105"
                            fill="none"
                            aria-hidden="true"
                          >
                            <path
                              d="M22 44h136c4 0 7-3 7-7v-5c0-4-3-7-8-8l-22-4-16-14c-3-3-7-4-11-4H62c-5 0-10 2-13 6L34 22l-12 3c-5 1-8 5-8 10v2c0 4 3 7 8 7z"
                              fill="currentColor"
                            />
                            <path
                              d="M54 22l12-12h42c3 0 6 1 8 3l10 9H54z"
                              fill="#f8fafc"
                              fillOpacity="0.9"
                            />
                            <circle cx="48" cy="46" r="10" fill="#1e293b" />
                            <circle cx="48" cy="46" r="4.5" fill="#facc15" />
                            <circle cx="134" cy="46" r="10" fill="#1e293b" />
                            <circle cx="134" cy="46" r="4.5" fill="#facc15" />
                          </svg>
                        </div>
                      ) : (
                        <>
                          <img
                            src={car.image}
                            alt={`${car.name} — ${car.models}`}
                            loading="lazy"
                            onError={() =>
                              setFailedImages((prev) => ({ ...prev, [car.id]: true }))
                            }
                            className={`h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                              car.id === 'tempo'
                                ? 'object-[50%_58%] scale-[1.05] group-hover:scale-[1.11]'
                                : 'object-center group-hover:scale-[1.07]'
                            }`}
                          />
                          <div
                            className="pointer-events-none absolute inset-x-0 bottom-0 h-11 bg-gradient-to-t from-[#0b1428]/50 via-[#0b1428]/12 to-transparent"
                            aria-hidden="true"
                          />
                          <span className="pointer-events-none absolute bottom-2 left-2.5 inline-flex items-center rounded-md bg-[#0b1428]/82 px-2 py-0.5 text-[10px] font-bold tracking-[0.04em] text-white shadow-sm backdrop-blur-[2px] tabular-nums">
                            {formatINR(pricing.roundTripPerKm)}/km round-trip
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] text-slate-600">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Users className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        {car.seats} Seats
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Briefcase className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        {car.bags} Bags
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Snowflake className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        AC
                      </span>
                    </div>

                    <p className="mt-3 text-[12.5px] leading-snug text-slate-500">
                      {car.bestFor}
                    </p>
                  </div>

                  <div className="mt-5 flex items-end justify-between border-t border-slate-100 pt-4">
                    <div>
                      <div className="text-[10px] font-bold tracking-[0.08em] text-slate-400 uppercase">
                        One-way rate
                      </div>
                      <div className="font-display text-[19px] font-extrabold text-[#0b1428] tabular-nums">
                        {formatINR(pricing.oneWayPerKm)}
                        <span className="text-xs font-medium text-slate-500">/km</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectVehicle(car)}
                      className="inline-flex h-9 items-center justify-center rounded-lg bg-[#facc15] px-4 text-[12.5px] font-bold text-[#0b1428] transition-all duration-150 hover:bg-[#eab308] active:scale-97 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Book Cab
                    </button>
                  </div>
                </article>
              </Reveal>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
