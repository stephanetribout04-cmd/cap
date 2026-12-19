interface LogoMarkProps {
  size?: number;
}

export function LogoMark({ size = 40 }: LogoMarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="Cap">
      <defs>
        <linearGradient id="cap-logo-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2A8562" />
          <stop offset="1" stopColor="#17513C" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill="url(#cap-logo-bg)" />
      <path
        d="M10.5 16.5c5.2-2.1 9.5-1.2 13.5 1.9 4-3.1 8.3-4 13.5-1.9v14.2c-5.2-2-9.5-1.1-13.5 2-4-3.1-8.3-4-13.5-2V16.5Z"
        fill="#FFF8EA"
      />
      <path d="M24 18.4v14.3" stroke="#1E6B4E" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M15 21.2c2.4-.5 4.4-.2 6.3.8M15 25c2.4-.5 4.4-.2 6.3.8M26.7 22c1.9-1 3.9-1.3 6.3-.8M26.7 25.8c1.9-1 3.9-1.3 6.3-.8" stroke="#1E6B4E" strokeWidth="1.6" strokeLinecap="round" opacity=".55" />
      <circle cx="36" cy="12.5" r="4.2" fill="#F26B4E" />
      <path d="M36 10.6v3.8M34.1 12.5h3.8" stroke="#FFF8EA" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  return (
    <span className={`logo ${light ? "logo-light" : ""}`}>
      <LogoMark size={compact ? 34 : 40} />
      <span className="logo-text">
        <span className="logo-name">Cap</span>
        {!compact && <span className="logo-tag">ton copilote Pronote</span>}
      </span>
    </span>
  );
}
