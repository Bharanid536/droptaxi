interface BrandLogoProps {
  variant?: 'light' | 'dark';
  showTagline?: boolean;
}

export function BrandLogo({ variant = 'light', showTagline = false }: BrandLogoProps) {
  const isDark = variant === 'dark';
  const logoUrl = `${import.meta.env.BASE_URL}logo-avighna-gold.png?v=4`;

  return (
    <span className="inline-flex items-center gap-2.5 shrink-0 select-none">
      {isDark ? (
        <span className="flex h-11 w-11 items-center justify-center shrink-0">
          <img
            src={logoUrl}
            alt="Avighna Travels emblem"
            width={44}
            height={44}
            className="h-full w-full object-contain drop-shadow-[0_2px_8px_rgba(250,204,21,0.22)]"
          />
        </span>
      ) : (
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0b1428] p-1 shadow-[0_6px_14px_-8px_rgba(11,20,40,0.5)] ring-1 ring-[#eab308]/35 shrink-0 transition-transform duration-200 hover:scale-[1.03]">
          <img
            src={logoUrl}
            alt="Avighna Travels emblem"
            width={36}
            height={36}
            className="h-full w-full object-contain"
          />
        </span>
      )}
      <span className="flex flex-col leading-none">
        <span
          className={`font-display text-[15px] font-extrabold tracking-tight whitespace-nowrap ${
            isDark ? 'text-white' : 'text-[#0b1428]'
          }`}
        >
          AVIGHNA TRAVELS
          <span className="text-[#eab308]">.</span>
        </span>
        {showTagline && (
          <span
            className={`mt-1 text-[9px] font-semibold tracking-[0.14em] uppercase whitespace-nowrap ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            Intercity &amp; Airport Taxi
          </span>
        )}
      </span>
    </span>
  );
}
