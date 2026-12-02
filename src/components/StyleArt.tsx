// Shows the hairstyle's reference photo when an admin has uploaded one; otherwise a clearly
// labelled, procedurally drawn illustration of the silhouette (never a fake "photo").
import { memo, useId, useState } from 'react';
import type { Hairstyle } from '@/lib/types';
import { cn, hashString } from '@/lib/cn';

const PALETTES = [
  ['#2a1d17', '#7a4a2c'], ['#1f1a24', '#6e4a5e'], ['#14201d', '#3f6b5c'], ['#251a12', '#a06a3a'],
  ['#1b1b22', '#545c7a'], ['#2b1416', '#8e3b3f'], ['#1d1a14', '#8a7346'], ['#16161a', '#4a3a30'],
];

type Kind = 'bald' | 'short' | 'fade' | 'tall' | 'afro' | 'braids' | 'locs' | 'straight' | 'bob' | 'bun' | 'knots' | 'spikes' | 'waves' | 'curls' | 'cornrows';

export function hairKind(s: Pick<Hairstyle, 'name' | 'tags' | 'length' | 'texture' | 'catalog'>): Kind {
  const t = (s.name + ' ' + s.tags.join(' ')).toLowerCase();
  const long = s.length === 'long' || s.length === 'very_long';
  if (/bald|chiskop|clean shave/.test(t)) return 'bald';
  if (/thread|kiko|isi owu/.test(t)) return 'spikes';
  if (/bantu|zulu|knots/.test(t)) return 'knots';
  if (/bun|updo|puff|ponytail|crown|shuku|suku|koroba|gele/.test(t)) return 'bun';
  if (/high top|flat top/.test(t)) return 'tall';
  if (/loc|barrel/.test(t)) return long || s.length === 'medium' ? 'locs' : 'short';
  if (/wave/.test(t) && s.length === 'short') return 'waves';
  if (/braid|twist|plait|kitso|didi|himba/.test(t)) return long ? 'braids' : 'cornrows';
  if (/cornrow|ghana|all back|kolese|stitch|panumo|patewo|eko|ipako|ojompeti/.test(t)) return long && /ponytail|lemonade/.test(t) ? 'braids' : 'cornrows';
  if (/afro|twa|coils|twist out|braid out|wash/.test(t)) return s.length === 'short' ? 'curls' : 'afro';
  if (/bob|pixie/.test(t)) return s.length === 'short' ? 'short' : 'bob';
  if (/fade|taper|buzz|low cut|caesar|crew|edge|line|cut|mohawk|punk|crop/.test(t)) return /fade|taper/.test(t) ? 'fade' : 'short';
  if (s.texture === 'curly' || s.texture === 'coily') return long ? 'afro' : 'curls';
  if (long) return 'straight';
  return 'short';
}

const CAP = 'M60 116 C 56 72, 78 56, 100 56 C 122 56, 144 72, 140 116 C 134 96, 120 86, 100 86 C 80 86, 66 96, 60 116 Z';

function Hair({ kind, id }: { kind: Kind; id: string }) {
  const fill = `url(#hair-${id})`;
  const line = 'rgba(243,217,177,.55)';
  switch (kind) {
    case 'bald':
      return <path d="M74 84 C 84 74, 96 72, 106 74" stroke="rgba(255,255,255,.35)" strokeWidth="3" fill="none" strokeLinecap="round" />;
    case 'fade':
      return <><path d={CAP} fill={`url(#fade-${id})`} /><path d="M70 72 C 86 62, 114 62, 130 72" stroke={line} strokeWidth="1" fill="none" /></>;
    case 'short':
      return <path d={CAP} fill={fill} />;
    case 'tall':
      return <path d="M62 112 L60 40 Q100 32 140 40 L138 112 C 130 92, 116 86, 100 86 C 84 86, 70 92, 62 112 Z" fill={fill} />;
    case 'waves':
      return <><path d={CAP} fill={fill} />{[66, 72, 78].map((y, i) => <path key={i} d={`M${72 + i * 3} ${y + 8} Q100 ${y - 4} ${128 - i * 3} ${y + 8}`} stroke={line} strokeWidth="1.4" fill="none" />)}</>;
    case 'afro':
      return <><circle cx="100" cy="96" r="66" fill={fill} />{Array.from({ length: 18 }).map((_, i) => { const a = (i / 18) * Math.PI * 2; return <circle key={i} cx={100 + Math.cos(a) * 60} cy={96 + Math.sin(a) * 60} r="9" fill={fill} />; })}</>;
    case 'curls':
      return <>{Array.from({ length: 14 }).map((_, i) => { const a = Math.PI + (i / 13) * Math.PI; return <circle key={i} cx={100 + Math.cos(a) * 42} cy={100 + Math.sin(a) * 44} r="11" fill={fill} />; })}<path d={CAP} fill={fill} /></>;
    case 'bob':
      return <path d="M54 170 C 46 110, 60 54, 100 54 C 140 54, 154 110, 146 170 C 140 150, 138 120, 132 104 C 120 88, 80 88, 68 104 C 62 120, 60 150, 54 170 Z" fill={fill} />;
    case 'straight':
      return <path d="M50 228 C 44 140, 52 54, 100 54 C 148 54, 156 140, 150 228 L 136 228 C 138 170, 136 120, 130 104 C 120 88, 80 88, 70 104 C 64 120, 62 170, 64 228 Z" fill={fill} />;
    case 'bun':
      return <><circle cx="100" cy="42" r="20" fill={fill} /><path d={CAP} fill={fill} />{[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${70 + i * 15} 100 Q${80 + i * 10} 70 100 46`} stroke={line} strokeWidth="1" fill="none" />)}</>;
    case 'knots':
      return <><path d={CAP} fill={fill} />{[[72, 80], [92, 66], [112, 66], [130, 80], [82, 96], [118, 96], [100, 84]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="8.5" fill={fill} stroke={line} strokeWidth="1" />)}</>;
    case 'spikes':
      return <><path d={CAP} fill={fill} />{[64, 80, 100, 120, 136].map((x, i) => <path key={i} d={`M${x - 4} ${74 - (i === 2 ? 6 : 0)} L${x + (x - 100) * 0.25} ${24 + Math.abs(x - 100) * 0.4} L${x + 4} ${74 - (i === 2 ? 6 : 0)} Z`} fill={fill} stroke={line} strokeWidth=".8" />)}</>;
    case 'cornrows':
      return <><path d={CAP} fill={fill} />{[-24, -12, 0, 12, 24].map((dx, i) => <path key={i} d={`M${100 + dx * 1.4} 90 Q${100 + dx} 70 ${100 + dx * 0.6} 58`} stroke={line} strokeWidth="1.6" strokeDasharray="3 2" fill="none" />)}</>;
    case 'braids':
    case 'locs': {
      const w = kind === 'locs' ? 6 : 3.4;
      const xs = [58, 64, 70, 130, 136, 142];
      return <>
        {xs.map((x, i) => <path key={i} d={`M${x} 96 C ${x + (x < 100 ? -6 : 6)} 150, ${x + (x < 100 ? -4 : 4)} 190, ${x + (x < 100 ? -2 : 2)} 228`} stroke={fill} strokeWidth={w} strokeLinecap="round" fill="none" />)}
        <path d={CAP} fill={fill} />
        {kind === 'braids' && [-20, -7, 7, 20].map((dx, i) => <path key={i} d={`M${100 + dx * 1.5} 92 Q${100 + dx} 70 ${100 + dx * 0.5} 58`} stroke={line} strokeWidth="1.2" strokeDasharray="3 2" fill="none" />)}
        {kind === 'locs' && [70, 86, 100, 114, 130].map((x, i) => <circle key={i} cx={x} cy={i % 2 ? 70 : 78} r="5" fill={fill} stroke={line} strokeWidth=".7" />)}
      </>;
    }
  }
}

export const StyleArt = memo(function StyleArt({ style, className, showBadge = true }: { style: Hairstyle; className?: string; showBadge?: boolean }) {
  const [broken, setBroken] = useState(false);
  const uid = useId().replace(/:/g, '');
  if (style.image_url && !broken) {
    return <img src={style.image_url} alt={`${style.name} reference`} loading="lazy" decoding="async" onError={() => setBroken(true)} className={cn('size-full object-cover', className)} />;
  }
  const h = hashString(style.slug);
  const [a, b] = PALETTES[h % PALETTES.length];
  const id = style.slug.replace(/[^a-z0-9]/g, '') + uid;
  const kind = hairKind(style);
  return (
    <div className={cn('relative size-full overflow-hidden', className)} style={{ background: `radial-gradient(120% 90% at ${20 + (h % 60)}% 10%, ${b} 0%, ${a} 70%)` }}>
      <svg viewBox="0 0 200 240" className="absolute inset-0 size-full" preserveAspectRatio="xMidYMax meet" role="img" aria-label={`${style.name} silhouette illustration`}>
        <defs>
          <linearGradient id={`hair-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2b2019" /><stop offset="1" stopColor="#0b0807" /></linearGradient>
          <linearGradient id={`fade-${id}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#0b0807" stopOpacity=".25" /><stop offset=".3" stopColor="#120d0a" stopOpacity="1" /><stop offset=".7" stopColor="#120d0a" stopOpacity="1" /><stop offset="1" stopColor="#0b0807" stopOpacity=".25" />
          </linearGradient>
          <linearGradient id={`skin-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="rgba(243,217,177,.22)" /><stop offset="1" stopColor="rgba(243,217,177,.08)" /></linearGradient>
        </defs>
        <path d="M34 240 C 42 200, 76 188, 100 188 C 124 188, 158 200, 166 240 Z" fill="rgba(243,217,177,.10)" stroke="rgba(243,217,177,.35)" strokeWidth="1" />
        <rect x="88" y="160" width="24" height="32" rx="10" fill={`url(#skin-${id})`} />
        {kind === 'afro' || kind === 'straight' || kind === 'bob' ? <Hair kind={kind} id={id} /> : null}
        <ellipse cx="100" cy="122" rx="38" ry="48" fill={`url(#skin-${id})`} stroke="rgba(243,217,177,.45)" strokeWidth="1.2" />
        {!(kind === 'afro' || kind === 'straight' || kind === 'bob') ? <Hair kind={kind} id={id} /> : <path d={CAP} fill={`url(#hair-${id})`} />}
      </svg>
      {showBadge && (
        <span className="absolute left-2.5 top-2.5 rounded-full bg-black/40 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white/80 backdrop-blur">Illustration</span>
      )}
    </div>
  );
});
