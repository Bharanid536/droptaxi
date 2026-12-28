import { Facebook, Instagram, Mail, MapPin, Phone, Twitter, Youtube } from 'lucide-react';
import { CONTACT_INFO, ROUTES } from '../data/travelData';
import type { RouteItem, TripType } from '../types/travel';
import { BrandLogo } from './BrandLogo';

interface FooterProps {
  onSelectService: (tripType: TripType) => void;
  onBookRoute: (route: RouteItem) => void;
  onOpenLegal: (doc: 'privacy' | 'terms') => void;
}

export function Footer({ onSelectService, onBookRoute, onOpenLegal }: FooterProps) {
  const chennaiRoutes = ROUTES.filter((r) => r.from === 'Chennai').slice(0, 6);

  const serviceLinks: { label: string; tripType: TripType; isAnchor?: boolean }[] = [
    { label: 'One-Way Taxi', tripType: 'one-way' },
    { label: 'Round-Trip Taxi', tripType: 'round-trip' },
    { label: 'Airport Transfers', tripType: 'airport' },
    { label: 'Outstation Cabs', tripType: 'one-way', isAnchor: true },
    { label: 'Local City Rides', tripType: 'local' },
  ];

  return (
    <footer className="bg-[#070d1b] text-slate-300">
      <div className="mx-auto max-w-[1680px] px-4 pb-10 pt-14 sm:px-6 lg:px-10 xl:px-14 2xl:px-16">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-[1.45fr_0.85fr_0.95fr_1fr_1.15fr] lg:gap-8">
          {/* Column 1: Brand */}
          <div>
            <a href="#home" aria-label="Avighna Travels Home">
              <BrandLogo variant="dark" />
            </a>
            <p className="mt-4 max-w-xs text-[13.5px] leading-relaxed text-slate-400">
              Reliable intercity one-way cabs, round-trip packages, airport transfers, and
              outstation rides designed around comfort, punctuality, and transparent pricing.
            </p>
            <div className="mt-5 flex items-center gap-2.5">
              {[
                { label: 'Facebook', icon: Facebook, href: '#contact' },
                { label: 'Instagram', icon: Instagram, href: '#contact' },
                { label: 'Twitter', icon: Twitter, href: '#contact' },
                { label: 'YouTube', icon: Youtube, href: '#contact' },
              ].map((social) => {
                const Icon = social.icon;
                return (
                  <a
                    key={social.label}
                    href={social.href}
                    aria-label={social.label}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/5 text-slate-300 transition-colors hover:border-[#facc15]/50 hover:text-[#facc15]"
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                );
              })}
            </div>
          </div>

          {/* Column 2: Quick Links */}
          <div>
            <h3 className="font-display text-[11.5px] font-bold tracking-[0.12em] text-white uppercase">
              Quick Links
            </h3>
            <ul className="mt-4 space-y-2.5 text-[13.5px]">
              {[
                { label: 'Home', href: '#home' },
                { label: 'About Us', href: '#about' },
                { label: 'Our Services', href: '#services' },
                { label: 'Popular Places', href: '#places' },
                { label: 'Popular Routes', href: '#routes' },
                { label: 'FAQ', href: '#faq' },
                { label: 'Contact Us', href: '#contact' },
              ].map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    className="text-slate-400 transition-colors hover:text-[#facc15]"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Our Services */}
          <div>
            <h3 className="font-display text-[11.5px] font-bold tracking-[0.12em] text-white uppercase">
              Our Services
            </h3>
            <ul className="mt-4 space-y-2.5 text-[13.5px]">
              {serviceLinks.map((item) => (
                <li key={item.label}>
                  <button
                    type="button"
                    onClick={() => {
                      if (item.isAnchor) {
                        document.getElementById('routes')?.scrollIntoView({ behavior: 'smooth' });
                      } else {
                        onSelectService(item.tripType);
                      }
                    }}
                    className="text-left text-slate-400 transition-colors hover:text-[#facc15] cursor-pointer"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: Popular Routes */}
          <div>
            <h3 className="font-display text-[11.5px] font-bold tracking-[0.12em] text-white uppercase">
              Popular Routes
            </h3>
            <ul className="mt-4 space-y-2.5 text-[13.5px]">
              {chennaiRoutes.map((route) => (
                <li key={route.id}>
                  <button
                    type="button"
                    onClick={() => onBookRoute(route)}
                    className="text-left text-slate-400 transition-colors hover:text-[#facc15] cursor-pointer"
                  >
                    {route.from} to {route.to}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 5: Contact Us */}
          <div>
            <h3 className="font-display text-[11.5px] font-bold tracking-[0.12em] text-white uppercase">
              Contact Us
            </h3>
            <ul className="mt-4 space-y-3.5 text-[13.5px] text-slate-400">
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#facc15]" aria-hidden="true" />
                <span className="leading-snug">
                  {CONTACT_INFO.addressLines.map((line) => (
                    <span key={line} className="block">
                      {line}
                    </span>
                  ))}
                </span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 shrink-0 text-[#facc15]" aria-hidden="true" />
                <a
                  href={CONTACT_INFO.phoneHref}
                  className="hover:text-[#facc15] transition-colors tabular-nums"
                >
                  {CONTACT_INFO.phoneDisplay}
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#facc15]" aria-hidden="true" />
                <a
                  href={CONTACT_INFO.emailHref}
                  className="break-all leading-snug hover:text-[#facc15] transition-colors"
                >
                  {CONTACT_INFO.email}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-white/10 pt-6 text-[12px] text-slate-500 sm:flex-row sm:items-center">
          <p>&copy; 2026 Avighna Travels. All rights reserved.</p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="hover:text-slate-300 transition-colors cursor-pointer"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="hover:text-slate-300 transition-colors cursor-pointer"
            >
              Terms &amp; Conditions
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
