import { useId } from "react";

/** RunIQ app mark (rounded gradient tile with the "Q"), from the brand
 * assets. Inline SVG so it needs no static file in the production image. */
export function LogoMark({ size = 38, className }: { size?: number; className?: string }) {
  const g = useId();
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width={size} height={size} className={className} aria-hidden>
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7A5CFF" />
          <stop offset=".55" stopColor="#FF4D8D" />
          <stop offset="1" stopColor="#FFB938" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${g})`} />
      <circle cx="29" cy="29" r="14.5" fill="none" stroke="#fff" strokeWidth="7" />
      <circle cx="29" cy="29" r="14.5" fill="none" stroke="#C7457E" strokeWidth="1.3" strokeDasharray="3.2 3" opacity=".95" />
      <path d="M38 38.5 L44 45.5 L52 36" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Mark + "RunIQ" wordmark (the "IQ" in the brand gradient). */
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-3">
      <LogoMark size={size} />
      <span className="text-[22px] font-bold leading-none tracking-tight text-white">
        Run
        <span className="bg-[linear-gradient(90deg,#a27bff,#ff4d8d_60%,#ffb938)] bg-clip-text font-extrabold text-transparent">
          IQ
        </span>
      </span>
    </span>
  );
}
