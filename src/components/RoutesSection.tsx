import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Clock, Search, X } from 'lucide-react';
import { HUB_TABS, ROUTES } from '../data/travelData';
import { fetchRoutes } from '../services/api';
import { formatINR } from '../services/fareEngine';
import type { HubCity, RouteItem } from '../types/travel';
import { Reveal } from './Reveal';

interface RoutesSectionProps {
  onBookRoute: (route: RouteItem) => void;
}

type FilterValue = HubCity | 'All';

export function RoutesSection({ onBookRoute }: RoutesSectionProps) {
  const [selectedHub, setSelectedHub] = useState<FilterValue>('Chennai');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleRoutes, setVisibleRoutes] = useState<RouteItem[]>(() =>
    ROUTES.filter((r) => r.from === 'Chennai')
  );
  const [isLoading, setIsLoading] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const counts = useMemo(() => {
    const map: Record<FilterValue, number> = {
      Chennai: 0,
      Bangalore: 0,
      Coimbatore: 0,
      Madurai: 0,
      All: ROUTES.length,
    };
    ROUTES.forEach((route) => {
      map[route.from] += 1;
    });
    return map;
  }, []);

  // Simulated async API fetch with subtle skeletons when filtering routes
  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    fetchRoutes({ hub: selectedHub, query: searchQuery }).then((data) => {
      if (!cancelled) {
        setVisibleRoutes(data);
        setIsLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedHub, searchQuery]);

  const filterOptions: { value: FilterValue; label: string }[] = [
    ...HUB_TABS.map((city) => ({ value: city as FilterValue, label: `From ${city}` })),
    { value: 'All', label: 'All Routes' },
  ];

  return (
    <section id="routes" className="bg-[#f4f6f9] pb-16 pt-6 sm:pb-20 sm:pt-10">
      <div className="mx-auto max-w-[1680px] px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-16">
        <Reveal className="text-center">
          <p className="text-[11px] font-bold tracking-[0.14em] text-[#b45309] uppercase">
            Popular Routes
          </p>
          <h2 className="font-display mt-2 text-[clamp(1.75rem,3vw,2.35rem)] font-extrabold tracking-tight text-[#0b1428] [text-wrap:balance]">
            Fixed-estimate intercity drops across South India.
          </h2>
          <p className="mx-auto mt-2.5 max-w-xl text-[14.5px] leading-relaxed text-slate-600">
            Select your departure hub or search by city name to compare distance, drive time,
            and one-way sedan starting fares.
          </p>
        </Reveal>

        {/* City filter tabs + live search input */}
        <div className="mt-8 flex flex-col items-stretch justify-between gap-4 lg:flex-row lg:items-center">
          <div
            className="flex flex-wrap items-center justify-center gap-2 lg:justify-start"
            role="tablist"
            aria-label="Filter routes by departure city"
          >
            {filterOptions.map((opt) => {
              const isActive = selectedHub === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setSelectedHub(opt.value)}
                  className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[13px] font-semibold whitespace-nowrap shrink-0 transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b1428] ${
                    isActive
                      ? 'border-[#0b1428] bg-[#0b1428] text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:text-[#0b1428]'
                  }`}
                >
                  <span>{opt.label}</span>
                  <span
                    className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums transition-colors ${
                      isActive
                        ? 'bg-[#facc15] text-[#0b1428]'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {counts[opt.value]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative mx-auto w-full max-w-xs lg:mx-0">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                const next = e.target.value;
                setSearchQuery(next);
                if (next.trim() && selectedHub !== 'All') {
                  setSelectedHub('All');
                }
              }}
              placeholder="Search city or route..."
              aria-label="Search routes by city name"
              className="h-10 w-full rounded-full border border-slate-200 bg-white pl-9 pr-9 text-[13px] font-medium text-[#0b1428] placeholder:text-slate-400 focus:border-[#0b1428] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear route search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-[#0b1428] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Loading skeletons vs Route cards grid */}
        {isLoading ? (
          <div
            className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
            aria-label="Loading routes"
            aria-busy="true"
          >
            {Array.from({ length: selectedHub === 'All' ? 6 : 3 }).map((_, i) => (
              <div
                key={i}
                className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white"
              >
                <div className="skeleton-shimmer h-40 w-full" />
                <div className="space-y-4 p-5">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="skeleton-shimmer h-8 rounded-md" />
                    <div className="skeleton-shimmer h-8 rounded-md" />
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                    <div className="skeleton-shimmer h-9 w-24 rounded-md" />
                    <div className="skeleton-shimmer h-9 w-24 rounded-lg" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : visibleRoutes.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
            <p className="font-display text-[16px] font-bold text-[#0b1428]">
              No matching routes found for &ldquo;{searchQuery}&rdquo;
            </p>
            <p className="mt-1 text-[13.5px] text-slate-500">
              Try another city name, or use the booking widget above for a custom route fare.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedHub('All');
              }}
              className="mt-4 inline-flex h-9 items-center rounded-lg bg-[#0b1428] px-4 text-[13px] font-semibold text-white hover:bg-[#13203d] cursor-pointer"
            >
              Show All 18 Routes
            </button>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {visibleRoutes.map((route, idx) => {
              const headerClass =
                route.theme === 'coast'
                  ? 'route-card-header-coast'
                  : route.theme === 'hill'
                    ? 'route-card-header-hill'
                    : 'route-card-header';
              const imgFailed = failedImages[route.id];

              return (
                <article
                  key={`${selectedHub}-${searchQuery}-${route.id}`}
                  style={{ animationDelay: `${Math.min(idx, 5) * 45}ms` }}
                  className="animate-card-in group overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_6px_22px_-12px_rgba(11,20,40,0.12)] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1 hover:shadow-[0_18px_36px_-16px_rgba(11,20,40,0.2)]"
                >
                  <div
                    className={`${headerClass} relative flex h-40 flex-col justify-between overflow-hidden p-4`}
                  >
                    {!imgFailed && (
                      <img
                        src={route.image}
                        alt={`${route.from} to ${route.to} route scenery`}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [route.id]: true }))
                        }
                        className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105"
                      />
                    )}
                    <div
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070d1b]/90 via-[#0b1428]/35 to-[#0b1428]/35"
                      aria-hidden="true"
                    />

                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-bold text-[#0b1428] backdrop-blur-xs">
                        <span
                          className="h-2 w-2 rounded-full bg-[#facc15] border border-[#0b1428]/15"
                          aria-hidden="true"
                        />
                        <span>{route.label}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#0b1428]/85 px-2.5 py-1 text-[11px] font-semibold text-white tabular-nums backdrop-blur-xs">
                        <Clock className="h-3 w-3 text-[#facc15]" aria-hidden="true" />
                        <span>{route.duration}</span>
                      </span>
                    </div>

                    <div className="relative z-10 flex items-center gap-2.5 text-white">
                      <span className="font-display text-[17px] font-extrabold tracking-tight drop-shadow-xs sm:text-[18px]">
                        {route.from}
                      </span>
                      <span
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#facc15] text-[#0b1428] transition-transform duration-200 group-hover:translate-x-0.5"
                        aria-hidden="true"
                      >
                        <ArrowRight className="h-3.5 w-3.5 stroke-[2.5]" />
                      </span>
                      <span className="font-display text-[17px] font-extrabold tracking-tight drop-shadow-xs sm:text-[18px]">
                        {route.to}
                      </span>
                    </div>
                  </div>

                  <div className="p-5">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <div className="text-[11px] font-medium text-slate-400">
                          Est. Distance
                        </div>
                        <div className="mt-0.5 font-display text-[14.5px] font-bold text-[#0b1428] tabular-nums">
                          {route.distanceKm} km
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-medium text-slate-400">
                          Travel Time
                        </div>
                        <div className="mt-0.5 font-display text-[14.5px] font-bold text-[#0b1428] tabular-nums">
                          {route.duration}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-end justify-between border-t border-slate-100 pt-4">
                      <div>
                        <div className="text-[10px] font-bold tracking-[0.07em] text-slate-400 uppercase">
                          One-way fare from
                        </div>
                        <div className="mt-0.5 font-display text-[22px] font-extrabold leading-none text-[#0b1428] tabular-nums">
                          {formatINR(route.baseFare)}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onBookRoute(route)}
                        className="inline-flex h-9 items-center justify-center rounded-lg bg-[#facc15] px-4 text-[13px] font-bold text-[#0b1428] transition-all duration-150 hover:bg-[#eab308] active:scale-97 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b1428]"
                      >
                        Book Now
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <div className="gold-rule mx-auto mt-16 max-w-2xl" aria-hidden="true" />
      </div>
    </section>
  );
}
