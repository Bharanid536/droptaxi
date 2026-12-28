import { useEffect, useState } from 'react';
import { Menu, Phone, User, X } from 'lucide-react';
import { CONTACT_INFO } from '../data/travelData';
import { BrandLogo } from './BrandLogo';

interface NavbarProps {
  bookingCount: number;
  signedInUser: string | null;
  onBookNow: () => void;
  onOpenAccount: () => void;
}

const NAV_LINKS = [
  { label: 'Home', href: '#home' },
  { label: 'About Us', href: '#about' },
  { label: 'Our Services', href: '#services' },
  { label: 'Popular Places', href: '#places' },
  { label: 'Routes', href: '#routes' },
  { label: 'Contact Us', href: '#contact' },
];

export function Navbar({
  bookingCount,
  signedInUser,
  onBookNow,
  onOpenAccount,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const updateProgress = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      setScrollProgress(docHeight > 0 ? Math.min(1, Math.max(0, scrollTop / docHeight)) : 0);
      setIsScrolled(scrollTop > 36);
    };
    updateProgress();
    window.addEventListener('scroll', updateProgress, { passive: true });
    return () => window.removeEventListener('scroll', updateProgress);
  }, []);

  const handleLinkClick = () => {
    setMobileOpen(false);
  };

  const solidHeader = isScrolled || mobileOpen;

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 transition-all duration-300 ${
        solidHeader
          ? 'border-b border-white/10 bg-[#070e1d]/90 backdrop-blur-md shadow-[0_8px_24px_-12px_rgba(7,14,29,0.55)]'
          : 'border-b border-transparent bg-transparent'
      }`}
    >
      <div className="mx-auto flex h-[68px] max-w-[1680px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-16">
        <a
          href="#home"
          className="whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#facc15] rounded-md"
          aria-label="Avighna Travels Home"
        >
          <BrandLogo variant="dark" />
        </a>

        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-6 text-[13.5px] font-medium text-white/90"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="whitespace-nowrap shrink-0 py-1 transition-colors duration-150 hover:text-[#facc15] relative after:absolute after:bottom-0 after:left-0 after:h-[2px] after:w-0 after:bg-[#facc15] after:transition-all after:duration-200 hover:after:w-full"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-3 shrink-0">
          <a
            href={CONTACT_INFO.phoneHref}
            className="hidden xl:inline-flex items-center gap-1.5 text-[13px] font-semibold text-white/90 whitespace-nowrap shrink-0 hover:text-[#facc15] transition-colors tabular-nums"
          >
            <Phone className="h-3.5 w-3.5 text-[#facc15]" aria-hidden="true" />
            <span>{CONTACT_INFO.phoneDisplay}</span>
          </a>

          <button
            type="button"
            onClick={onOpenAccount}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/25 bg-transparent px-3.5 text-[13px] font-medium text-white whitespace-nowrap shrink-0 transition-colors duration-150 hover:border-[#facc15]/60 hover:bg-white/10 hover:text-[#facc15] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#facc15]"
          >
            <User className="h-3.5 w-3.5 text-white/75" aria-hidden="true" />
            <span>{signedInUser ? 'My Trips' : 'Login'}</span>
            {bookingCount > 0 && (
              <span className="ml-0.5 text-[11px] font-bold text-[#facc15] tabular-nums">
                ({bookingCount})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onBookNow}
            className="btn-gold-sheen inline-flex h-9 items-center justify-center rounded-lg bg-[#facc15] px-4 text-[13px] font-bold text-[#0b1428] whitespace-nowrap shrink-0 transition-all duration-150 hover:bg-[#eab308] active:scale-97 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#facc15]"
          >
            Book Now
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/25 bg-transparent text-white lg:hidden cursor-pointer hover:bg-white/10"
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="animate-slide-down border-t border-white/10 bg-[#070e1d]/95 backdrop-blur-lg px-4 pb-5 pt-3 lg:hidden">
          <nav className="flex flex-col space-y-1" aria-label="Mobile navigation">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={handleLinkClick}
                className="rounded-lg px-3 py-2.5 text-[15px] font-medium text-white/90 hover:bg-white/10 hover:text-[#facc15]"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="mt-4 flex flex-col gap-2.5 border-t border-white/10 pt-4">
            <a
              href={CONTACT_INFO.phoneHref}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/20 py-2.5 text-sm font-semibold text-white tabular-nums hover:border-[#facc15]/50 hover:text-[#facc15]"
            >
              <Phone className="h-4 w-4 text-[#facc15]" aria-hidden="true" />
              <span>{CONTACT_INFO.phoneDisplay}</span>
            </a>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenAccount();
                }}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-white/25 bg-transparent text-sm font-semibold text-white cursor-pointer hover:bg-white/10"
              >
                <User className="h-4 w-4" aria-hidden="true" />
                <span>{signedInUser ? 'My Trips' : 'Login'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onBookNow();
                }}
                className="btn-gold-sheen inline-flex h-11 items-center justify-center rounded-lg bg-[#facc15] text-sm font-bold text-[#0b1428] cursor-pointer"
              >
                Book Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Smooth scroll progress indicator */}
      <div
        aria-hidden="true"
        className="pointer-events-none h-[2px] w-full bg-transparent"
      >
        <div
          className="h-full origin-left bg-gradient-to-r from-[#eab308] via-[#facc15] to-[#fde047] transition-transform duration-100 ease-out"
          style={{ transform: `scaleX(${scrollProgress})` }}
        />
      </div>
    </header>
  );
}
