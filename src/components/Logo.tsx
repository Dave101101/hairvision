import { useId } from 'react';
import { Link } from 'react-router-dom';

export function Logo({ to = '/', compact = false }: { to?: string; compact?: boolean }) {
  const gid = 'lg' + useId().replace(/:/g, '');
  return (
    <Link to={to} className="group flex items-center gap-2.5" aria-label="HairVision AI home">
      <span className="grid size-9 place-items-center rounded-xl bg-[#0d0b0a] ring-1 ring-white/10">
        <svg viewBox="0 0 64 64" className="size-7" aria-hidden>
          <defs><linearGradient id={gid} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f3d9b1" /><stop offset=".55" stopColor="#d4a373" /><stop offset="1" stopColor="#c2705a" /></linearGradient></defs>
          <path d="M14 42c0-14 8-25 18-25s18 11 18 25" fill="none" stroke={`url(#${gid})`} strokeWidth="4" strokeLinecap="round" />
          <path d="M21 42c0-10 5-17 11-17s11 7 11 17" fill="none" stroke={`url(#${gid})`} strokeWidth="2.6" strokeLinecap="round" opacity=".7" />
        </svg>
      </span>
      {!compact && (
        <span className="leading-none">
          <span className="block font-display text-lg font-semibold tracking-tight">HairVision<span className="gold-text"> AI</span></span>
          <span className="block text-[10px] font-semibold uppercase tracking-[.22em] text-muted">by D³</span>
        </span>
      )}
    </Link>
  );
}

export function D3Badge({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs text-muted ${className}`}>
      Crafted by <span className="font-display font-semibold text-text">D³</span> — Dave the Developer
    </span>
  );
}
