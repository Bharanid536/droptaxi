import { CheckCircle2, MapPinned, Shield, Sparkles } from 'lucide-react';
import { Reveal } from './Reveal';

interface AboutSectionProps {
  onBookNow: () => void;
}

const PILLARS = [
  {
    title: 'Transparent One-Way Billing',
    description:
      'Pay strictly for the distance travelled on one-way highway drops. Tolls and permits are shared clearly at actual receipts.',
    icon: CheckCircle2,
  },
  {
    title: 'Verified Highway Chauffeurs',
    description:
      'Every driver completes identity checks, route briefings, and safe-speed checks across South India expressways and ghat roads.',
    icon: Shield,
  },
  {
    title: 'Sanitized AC Fleet',
    description:
      'Clean interiors, working dual-zone cooling, spacious boot space, and regular maintenance before every outstation dispatch.',
    icon: Sparkles,
  },
];

const HUBS = [
  { city: 'Chennai', corridors: 'Bangalore, Pondicherry, Madurai, Trichy, Coimbatore, Vellore' },
  { city: 'Bangalore', corridors: 'Chennai, Mysore, Coorg, Ooty, Coimbatore, Tirupati' },
  { city: 'Coimbatore', corridors: 'Ooty, Chennai, Madurai, Palakkad, Munnar' },
  { city: 'Madurai', corridors: 'Rameshwaram, Kodaikanal, Chennai, Kanyakumari' },
];

export function AboutSection({ onBookNow }: AboutSectionProps) {
  return (
    <section id="about" className="bg-[#f4f6f9] pb-16 pt-20 sm:pb-20 sm:pt-24">
      <div className="mx-auto max-w-[1680px] px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-16">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left visual panel */}
          <Reveal className="lg:col-span-5">
            <div className="flex h-full flex-col justify-between overflow-hidden rounded-2xl bg-[#0b1428] p-7 text-white sm:p-9">
              <div>
                <p className="text-[11px] font-bold tracking-[0.14em] text-[#facc15] uppercase">
                  About Avighna Travels
                </p>
                <h2 className="font-display mt-3 text-[clamp(1.65rem,2.6vw,2.2rem)] font-bold leading-[1.16] tracking-tight text-white [text-wrap:balance]">
                  Dependable road travel built for South India highways.
                </h2>
                <p className="mt-4 text-[14.5px] leading-relaxed text-slate-300">
                  Headquartered in Chennai, Avighna Travels operates punctual intercity drops,
                  round-trip rentals, and airport transfers connecting major cities, temple towns,
                  and hill stations across Tamil Nadu, Karnataka, Kerala, and Andhra Pradesh.
                </p>
              </div>

              <div className="mt-8 border-t border-white/10 pt-6">
                <div className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-[0.08em] text-[#facc15] uppercase">
                  <MapPinned className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Primary Dispatch Hubs</span>
                </div>
                <div className="space-y-3">
                  {HUBS.map((hub) => (
                    <div
                      key={hub.city}
                      className="flex flex-col gap-0.5 border-b border-white/8 pb-2.5 last:border-b-0 last:pb-0 sm:flex-row sm:items-baseline sm:gap-3"
                    >
                      <span className="w-24 shrink-0 text-[13.5px] font-bold text-white">
                        {hub.city}
                      </span>
                      <span className="text-[12.5px] leading-snug text-slate-400">
                        {hub.corridors}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Reveal>

          {/* Right standards column */}
          <Reveal delayMs={90} className="lg:col-span-7">
            <div className="flex h-full flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-7 sm:p-9">
              <div>
                <p className="text-[11px] font-bold tracking-[0.14em] text-[#b45309] uppercase">
                  Why Riders Choose Us
                </p>
                <h3 className="font-display mt-2.5 text-[clamp(1.4rem,2.2vw,1.85rem)] font-bold tracking-tight text-[#0b1428] [text-wrap:balance]">
                  Straightforward pricing, punctual pickups, and real human dispatch support.
                </h3>

                <div className="mt-7 divide-y divide-slate-100">
                  {PILLARS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div key={item.title} className="group flex items-start gap-4 py-4 first:pt-0 last:pb-0">
                        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#fef9c3] text-[#0b1428] transition-transform duration-200 group-hover:scale-105">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div>
                          <h4 className="font-display text-[15.5px] font-bold text-[#0b1428]">
                            {item.title}
                          </h4>
                          <p className="mt-1 text-[14px] leading-relaxed text-slate-600">
                            {item.description}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-6">
                <div className="text-[13px] text-slate-500">
                  Need a custom multi-city itinerary or corporate cab desk?
                </div>
                <button
                  type="button"
                  onClick={onBookNow}
                  className="inline-flex h-10 items-center justify-center rounded-lg bg-[#0b1428] px-5 text-[13px] font-semibold text-white transition-all duration-150 hover:bg-[#13203d] active:scale-97 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Request Instant Quote
                </button>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
