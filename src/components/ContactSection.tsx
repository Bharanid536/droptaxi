import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Send,
} from 'lucide-react';
import { CONTACT_INFO } from '../data/travelData';
import {
  buildInquiryWhatsAppUrl,
  createInquiryRecord,
} from '../services/api';
import { validateIndianPhone } from '../services/fareEngine';
import type { InquiryRecord } from '../types/travel';
import { Reveal } from './Reveal';

export function ContactSection() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [routeNote, setRouteNote] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedInquiry, setSubmittedInquiry] = useState<InquiryRecord | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }

    const phoneCheck = validateIndianPhone(phone);
    if (!phoneCheck.valid) {
      setError('Enter a valid 10-digit Indian mobile number (e.g. +91 98400 12345).');
      return;
    }

    setIsSubmitting(true);
    try {
      const saved = await createInquiryRecord({
        name: name.trim(),
        phone: phoneCheck.normalized,
        routeNote,
        message,
      });
      setSubmittedInquiry(saved);
      setName('');
      setPhone('');
      setRouteNote('');
      setMessage('');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section id="contact" className="bg-[#f4f6f9] py-16 sm:py-20">
      <div className="mx-auto max-w-[1680px] px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-16">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          {/* Contact info */}
          <Reveal className="lg:col-span-5">
            <div className="flex h-full flex-col justify-between rounded-2xl bg-[#0b1428] p-7 text-white sm:p-9">
              <div>
                <p className="text-[11px] font-bold tracking-[0.14em] text-[#facc15] uppercase">
                  Contact Us
                </p>
                <h2 className="font-display mt-2.5 text-[clamp(1.65rem,2.6vw,2.15rem)] font-extrabold leading-tight tracking-tight [text-wrap:balance]">
                  Speak directly with our 24/7 booking desk.
                </h2>
                <p className="mt-3 text-[14.5px] leading-relaxed text-slate-300">
                  Call or message us for urgent airport pickups, multi-day corporate itineraries,
                  or wedding fleet bookings across South India.
                </p>

                <div className="mt-8 space-y-5">
                  <div className="flex items-start gap-3.5">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[#facc15]">
                      <MapPin className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <div className="text-[11.5px] font-semibold tracking-[0.08em] text-slate-400 uppercase">
                        Dispatch Office
                      </div>
                      <p className="mt-0.5 text-[14px] leading-snug text-white">
                        {CONTACT_INFO.addressLines.map((line) => (
                          <span key={line} className="block">
                            {line}
                          </span>
                        ))}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[#facc15]">
                      <Phone className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <div className="text-[11.5px] font-semibold tracking-[0.08em] text-slate-400 uppercase">
                        Phone / WhatsApp
                      </div>
                      <a
                        href={CONTACT_INFO.phoneHref}
                        className="mt-0.5 inline-block text-[15px] font-bold text-white transition-colors hover:text-[#facc15] tabular-nums"
                      >
                        {CONTACT_INFO.phoneDisplay}
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[#facc15]">
                      <Mail className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-semibold tracking-[0.08em] text-slate-400 uppercase">
                        Email
                      </div>
                      <a
                        href={CONTACT_INFO.emailHref}
                        className="mt-0.5 inline-block break-all text-[14px] font-medium text-white transition-colors hover:text-[#facc15]"
                      >
                        {CONTACT_INFO.email}
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[#facc15]">
                      <Clock className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <div className="text-[11.5px] font-semibold tracking-[0.08em] text-slate-400 uppercase">
                        Hours
                      </div>
                      <p className="mt-0.5 text-[14px] text-white">{CONTACT_INFO.hours}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Reveal>

          {/* Inquiry form */}
          <Reveal delayMs={90} className="lg:col-span-7">
            <div className="h-full rounded-2xl border border-slate-200/90 bg-white p-7 sm:p-9">
              <h3 className="font-display text-[21px] font-extrabold tracking-tight text-[#0b1428]">
                Request a callback or custom fare
              </h3>
              <p className="mt-1.5 text-[14px] text-slate-600">
                Leave your route details and our dispatch desk will reply with the best available
                cab option.
              </p>

              {submittedInquiry ? (
                <div className="animate-fade-up mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-6">
                  <div className="flex items-start gap-3">
                    <CheckCircle2
                      className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700"
                      aria-hidden="true"
                    />
                    <div className="w-full">
                      <h4 className="font-display text-[16px] font-bold text-emerald-950">
                        Inquiry received — {submittedInquiry.id}
                      </h4>
                      <p className="mt-1 text-[14px] text-emerald-900">
                        Thank you, {submittedInquiry.name}. We&apos;ll call{' '}
                        <strong className="tabular-nums">{submittedInquiry.phone}</strong> shortly,
                        or tap below to send your details straight to WhatsApp.
                      </p>
                      <div className="mt-4 flex flex-wrap items-center gap-2.5">
                        <a
                          href={buildInquiryWhatsAppUrl(submittedInquiry)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#16a34a] px-4 text-[12.5px] font-bold text-white hover:bg-[#15803d]"
                        >
                          <MessageCircle className="h-4 w-4" aria-hidden="true" />
                          <span>Send on WhatsApp</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => setSubmittedInquiry(null)}
                          className="inline-flex h-9 items-center rounded-lg border border-emerald-300 bg-white px-4 text-[12.5px] font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                        >
                          Send another inquiry
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="contact-name"
                        className="mb-1.5 block text-[12px] font-semibold text-slate-700"
                      >
                        Full Name *
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        value={name}
                        onChange={(e) => {
                          setError('');
                          setName(e.target.value);
                        }}
                        placeholder="e.g. Arun Krishnan"
                        className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-[14px] text-[#0b1428] placeholder:text-slate-400 focus:border-[#0b1428] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="contact-phone"
                        className="mb-1.5 block text-[12px] font-semibold text-slate-700"
                      >
                        Indian Mobile Number (+91) *
                      </label>
                      <input
                        id="contact-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => {
                          setError('');
                          setPhone(e.target.value);
                        }}
                        placeholder="+91 98400 12345"
                        className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-[14px] text-[#0b1428] placeholder:text-slate-400 tabular-nums focus:border-[#0b1428] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="contact-route"
                      className="mb-1.5 block text-[12px] font-semibold text-slate-700"
                    >
                      Route or Service Needed
                    </label>
                    <input
                      id="contact-route"
                      type="text"
                      value={routeNote}
                      onChange={(e) => setRouteNote(e.target.value)}
                      placeholder="e.g. Chennai Airport to Pondicherry, Innova Crysta"
                      className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-[14px] text-[#0b1428] placeholder:text-slate-400 focus:border-[#0b1428] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="contact-message"
                      className="mb-1.5 block text-[12px] font-semibold text-slate-700"
                    >
                      Additional Details
                    </label>
                    <textarea
                      id="contact-message"
                      rows={3}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Travel date, passenger count, return plan, or luggage notes..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-[14px] text-[#0b1428] placeholder:text-slate-400 focus:border-[#0b1428] focus:outline-none"
                    />
                  </div>

                  {error && (
                    <p role="alert" className="text-[13px] font-medium text-red-600">
                      {error}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#facc15] px-6 text-[13.5px] font-bold text-[#0b1428] transition-all hover:bg-[#eab308] disabled:opacity-60 cursor-pointer"
                    >
                      <Send className="h-4 w-4" aria-hidden="true" />
                      <span>{isSubmitting ? 'Submitting...' : 'Send Inquiry'}</span>
                    </button>

                    <a
                      href={buildInquiryWhatsAppUrl({
                        id: 'DIRECT',
                        createdAt: new Date().toISOString(),
                        name: name.trim() || 'Rider',
                        phone: phone.trim() || 'Not provided',
                        routeNote: routeNote.trim() || undefined,
                        message: message.trim() || undefined,
                        status: 'Received',
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-5 text-[13.5px] font-semibold text-[#0b1428] transition-colors hover:border-[#16a34a] hover:text-[#15803d]"
                    >
                      <MessageCircle className="h-4 w-4 text-[#16a34a]" aria-hidden="true" />
                      <span>Send on WhatsApp</span>
                    </a>
                  </div>
                </form>
              )}
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
