import { useState } from 'react';
import { ChevronDown, Star } from 'lucide-react';
import { FAQ_ITEMS, TESTIMONIALS } from '../data/travelData';
import { Reveal } from './Reveal';

export function ReviewsAndFaqSection() {
  const [openFaqId, setOpenFaqId] = useState<string>(FAQ_ITEMS[0].id);

  return (
    <section className="bg-white py-16 sm:py-20">
      <div className="mx-auto max-w-[1680px] px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-16">
        {/* Testimonials */}
        <div>
          <Reveal className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-[11px] font-bold tracking-[0.14em] text-[#b45309] uppercase">
                Rider Feedback
              </p>
              <h2 className="font-display mt-2 text-[clamp(1.65rem,2.8vw,2.2rem)] font-extrabold tracking-tight text-[#0b1428]">
                Trusted by families and regular highway commuters.
              </h2>
            </div>
            <p className="text-[13.5px] font-medium text-slate-500">
              Verified intercity trips across Chennai, Bangalore &amp; Coimbatore
            </p>
          </Reveal>

          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
            {TESTIMONIALS.map((item, idx) => (
              <Reveal key={item.id} delayMs={idx * 70}>
                <article className="flex h-full flex-col justify-between rounded-2xl border border-slate-200 bg-[#f8fafc] p-6 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[0_14px_28px_-18px_rgba(11,20,40,0.16)]">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className="flex items-center gap-0.5 text-[#eab308]"
                        aria-label={`${item.rating} out of 5 stars`}
                      >
                        {Array.from({ length: item.rating }).map((_, starIdx) => (
                          <Star key={starIdx} className="h-4 w-4 fill-current" aria-hidden="true" />
                        ))}
                      </div>
                      <span className="text-[11.5px] font-semibold text-slate-500">
                        {item.route}
                      </span>
                    </div>

                    <p className="mt-4 text-[14.5px] leading-relaxed text-slate-700">
                      &ldquo;{item.quote}&rdquo;
                    </p>
                  </div>

                  <div className="mt-5 border-t border-slate-200/80 pt-4">
                    <div className="font-display text-[14.5px] font-bold text-[#0b1428]">
                      {item.name}
                    </div>
                    <div className="text-[12.5px] text-slate-500">{item.role}</div>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </div>

        {/* FAQ Accordion */}
        <Reveal className="mt-18 scroll-mt-24 grid grid-cols-1 gap-8 border-t border-slate-200 pt-16 lg:grid-cols-12">
          <div id="faq" className="lg:col-span-4 scroll-mt-24">
            <p className="text-[11px] font-bold tracking-[0.14em] text-[#b45309] uppercase">
              FAQ
            </p>
            <h2 className="font-display mt-2 text-[clamp(1.6rem,2.6vw,2.1rem)] font-extrabold leading-tight tracking-tight text-[#0b1428] [text-wrap:balance]">
              Common questions before you ride.
            </h2>
            <p className="mt-3 text-[14.5px] leading-relaxed text-slate-600">
              Clear answers on one-way fares, highway tolls, flight delays, and cancellation
              timing.
            </p>
          </div>

          <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white lg:col-span-8">
            {FAQ_ITEMS.map((faq) => {
              const isOpen = openFaqId === faq.id;
              return (
                <div key={faq.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqId(isOpen ? '' : faq.id)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-slate-50 cursor-pointer sm:px-6"
                  >
                    <span className="font-display text-[15px] font-bold text-[#0b1428]">
                      {faq.question}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-[#0b1428]' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <div className="animate-fade-up px-5 pb-5 text-[14px] leading-relaxed text-slate-600 sm:px-6">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
