export function SafetyMark({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" fill="none" aria-hidden>
      <rect width="64" height="64" rx="20" fill="#F0C419" />
      <path d="M32 10 50 18v14.5c0 11.2-7.6 19.4-18 22.5-10.4-3.1-18-11.3-18-22.5V18L32 10Z" fill="#1C1603" />
      <path d="M32 16.5 45 22v10.2c0 8-5.3 13.8-13 16.2-7.7-2.4-13-8.2-13-16.2V22l13-5.5Z" fill="#F0C419" />
      <path d="M24.5 32.2 29.4 37l10.4-11.2" stroke="#1C1603" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SafetyHeroArt() {
  return (
    <div className="safety-hero relative mx-auto w-full max-w-md">
      <div className="absolute inset-6 rounded-full bg-accent/15 blur-3xl" />
      <svg viewBox="0 0 420 420" className="relative h-auto w-full" role="img" aria-label="Хөдөлмөрийн аюулгүй байдлын хамгаалалт">
        <circle cx="210" cy="210" r="168" fill="#1B1E16" stroke="#34392B" strokeWidth="2" />
        <circle cx="210" cy="210" r="132" fill="none" stroke="#F0C419" strokeOpacity="0.25" strokeWidth="10" strokeDasharray="18 14" className="safety-ring" />
        <path d="M210 78 318 124v78c0 62-42 108-108 126-66-18-108-64-108-126v-78L210 78Z" fill="#24281D" stroke="#F0C419" strokeWidth="6" />
        <path d="M148 168c0-38 28-70 62-70s62 32 62 70v10H148v-10Z" fill="#F0C419" />
        <rect x="138" y="176" width="144" height="18" rx="9" fill="#F6F1E4" />
        <path d="M168 210h84v58c0 18-16 32-42 32s-42-14-42-32v-58Z" fill="#F6F1E4" />
        <circle cx="188" cy="236" r="7" fill="#1C1603" />
        <circle cx="232" cy="236" r="7" fill="#1C1603" />
        <path d="M196 262c8 8 20 8 28 0" stroke="#1C1603" strokeWidth="4" strokeLinecap="round" />
        <rect x="118" y="318" width="54" height="18" rx="6" fill="#EF6B57" />
        <rect x="183" y="318" width="54" height="18" rx="6" fill="#F0A14A" />
        <rect x="248" y="318" width="54" height="18" rx="6" fill="#8DCA78" />
      </svg>
      <div className="safety-float absolute -left-2 top-10 rounded-2xl border border-line bg-elevated px-3 py-2 text-xs font-semibold shadow-lg">
        Хамгаалах хэрэгсэл
      </div>
      <div className="safety-float absolute -right-1 bottom-16 rounded-2xl border border-line bg-elevated px-3 py-2 text-xs font-semibold shadow-lg">
        Эрсдэлийн оноо
      </div>
    </div>
  );
}

export function SafetyFeatureIcon({ kind }: { kind: "ppe" | "scan" | "review" }) {
  const common = "h-11 w-11 rounded-2xl bg-accent/15 p-2.5 text-accent";
  if (kind === "ppe") {
    return (
      <span className={common}>
        <svg viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M4 13c0-5 3.6-9 8-9s8 4 8 9v1H4v-1Z" stroke="currentColor" strokeWidth="1.8" />
          <path d="M3 15h18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </span>
    );
  }
  if (kind === "scan") {
    return (
      <span className={common}>
        <svg viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M4 8V5h3M20 8V5h-3M4 16v3h3M20 16v3h-3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M7 12h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </span>
    );
  }
  return (
    <span className={common}>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden>
        <path d="M12 3 20 7v6c0 4.4-3.2 7.4-8 8.5C7.2 20.4 4 17.4 4 13V7l8-4Z" stroke="currentColor" strokeWidth="1.8" />
        <path d="m8.8 12.2 2.2 2.2 4.4-4.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </span>
  );
}
