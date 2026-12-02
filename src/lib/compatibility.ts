// Hairstyle compatibility: explains WHY a style may suit someone, based on
// estimated face proportions and stated preferences. These are styling
// heuristics, never a rating of attractiveness.
import type { FaceScan, FaceShape, Hairstyle, Preferences } from './types';

export interface Compatibility {
  total: number; // 0-100
  face: number | null; // null if no scan
  style: number;
  reasons: string[];
  cautions: string[];
}

const has = (s: Hairstyle, ...words: string[]) => words.some((w) => s.tags.some((t) => t.includes(w)) || s.name.toLowerCase().includes(w));

type Rule = { shapes: FaceShape[]; test: (s: Hairstyle) => boolean; delta: number; reason: string };

const RULES: Rule[] = [
  { shapes: ['round'], test: (s) => has(s, 'high top', 'high fade', 'mohawk', 'punk', 'pompadour', 'updo', 'bun', 'ponytail'), delta: 10, reason: 'Height on top elongates a rounder face.' },
  { shapes: ['round'], test: (s) => s.length === 'long' || s.length === 'very_long', delta: 6, reason: 'Longer lengths draw the eye downward, adding length to a round face.' },
  { shapes: ['round'], test: (s) => has(s, 'bob') && s.length === 'medium', delta: -6, reason: 'A chin-length bob can widen a round face at its fullest point.' },
  { shapes: ['rectangle'], test: (s) => has(s, 'afro', 'curl', 'bob', 'bangs', 'fringe', 'puff', 'wave'), delta: 10, reason: 'Width and volume at the sides balance a longer face.' },
  { shapes: ['rectangle'], test: (s) => has(s, 'high top', 'high fade', 'mohawk', 'bun', 'genie'), delta: -10, reason: 'Extra height can make a longer face look longer still.' },
  { shapes: ['square'], test: (s) => s.texture === 'curly' || s.texture === 'wavy' || has(s, 'textured', 'twist', 'layer', 'boho', 'goddess'), delta: 8, reason: 'Soft texture and movement complement a strong, angular jaw.' },
  { shapes: ['square'], test: (s) => has(s, 'buzz', 'bald', 'skin fade', 'crew'), delta: 4, reason: 'Short clean cuts show off a defined jawline.' },
  { shapes: ['heart'], test: (s) => has(s, 'bob', 'curl', 'side part', 'lemonade', 'side'), delta: 8, reason: 'Fullness near the jaw balances a wider forehead.' },
  { shapes: ['heart'], test: (s) => has(s, 'slick', 'all back', 'sleek bun'), delta: -5, reason: 'Pulled-back styles emphasise forehead width.' },
  { shapes: ['diamond'], test: (s) => has(s, 'fringe', 'bangs', 'caesar', 'crop', 'bob', 'fulani'), delta: 8, reason: 'Styles with fullness at the forehead or chin soften prominent cheekbones.' },
  { shapes: ['triangle'], test: (s) => has(s, 'afro', 'curl', 'high top', 'crop', 'puff', 'volume'), delta: 9, reason: 'Volume on top balances a wider jawline.' },
  { shapes: ['triangle'], test: (s) => has(s, 'bob') && s.length === 'medium', delta: -6, reason: 'Chin-length volume adds width at the jaw.' },
  { shapes: ['oval'], test: () => true, delta: 4, reason: 'Balanced proportions suit a wide range of cuts.' },
];

const LENGTH_ORDER = ['short', 'medium', 'long', 'very_long'];

export function scoreHairstyle(style: Hairstyle, scan: FaceScan | null, prefs: Preferences | null): Compatibility {
  const reasons: string[] = [];
  const cautions: string[] = [];

  // ── Face compatibility ──────────────────────────────────────────────────────
  let face: number | null = null;
  if (scan) {
    const shape = scan.face_shape;
    const listed = style.suits_face_shapes.includes(shape);
    face = listed ? 80 : 60;
    if (listed) reasons.push(`Our stylists list ${style.name} as a good match for ${shape} face shapes.`);
    for (const r of RULES) {
      if (r.shapes.includes(shape) && r.test(style)) {
        face += r.delta;
        (r.delta >= 0 ? reasons : cautions).push(r.reason);
      }
    }
    // Uncertain scans pull the score toward neutral.
    const certainty = Math.min(1, Math.max(0.3, scan.confidence * 1.6));
    face = Math.round(65 + (face - 65) * certainty);
    face = clamp(face);
  }

  // ── Preference / lifestyle suitability ─────────────────────────────────────
  let style_ = 70;
  if (prefs?.lengths?.length) {
    if (prefs.lengths.includes(style.length)) { style_ += 10; reasons.push(`Matches your preferred ${style.length.replace('_', ' ')} length.`); }
    else {
      const gap = Math.min(...prefs.lengths.map((l) => Math.abs(LENGTH_ORDER.indexOf(l) - LENGTH_ORDER.indexOf(style.length))));
      style_ -= gap * 6;
      if (gap >= 2) cautions.push('Quite different from the lengths you said you prefer.');
    }
  }
  if (prefs?.maintenance?.length) {
    if (prefs.maintenance.includes(style.maintenance)) { style_ += 10; reasons.push(`${cap(style.maintenance)} maintenance fits your routine.`); }
    else if (style.maintenance === 'high') { style_ -= 10; cautions.push('Needs more upkeep than you indicated.'); }
  }
  if (prefs?.natural_texture && style.texture !== 'any') {
    const nat = prefs.natural_texture;
    const kinky = (t: string) => t === 'coily' || t === 'curly';
    if (nat === style.texture) { style_ += 8; reasons.push('Works with your natural hair texture — no extensions or straightening needed.'); }
    else if (kinky(nat) && style.texture === 'straight' && !has(style, 'wig', 'frontal', 'senegalese', 'silk press')) { style_ -= 4; cautions.push('Would need straightening, a wig or extensions to match your natural texture.'); }
    else if (has(style, 'braid', 'twist', 'loc', 'wig', 'frontal')) { reasons.push('Achievable with extensions or a unit regardless of natural texture.'); }
  }
  if (prefs?.textures?.length && prefs.textures.includes(style.texture)) { style_ += 6; }
  if (prefs?.vibes?.length && prefs.vibes.some((v) => style.tags.includes(v) || (v === 'heritage' && !!style.region))) {
    style_ += 6;
    reasons.push('Matches the looks you told us you love.');
  }
  style_ = clamp(style_);

  const total = face === null ? style_ : Math.round(face * 0.6 + style_ * 0.4);
  if (face === null) cautions.push('Scan your face to unlock face-shape compatibility.');
  return { total, face, style: style_, reasons: dedupe(reasons).slice(0, 5), cautions: dedupe(cautions).slice(0, 3) };
}

export function recommend(styles: Hairstyle[], scan: FaceScan | null, prefs: Preferences | null, limit = 12) {
  return styles
    .map((s) => ({ style: s, compat: scoreHairstyle(s, scan, prefs) }))
    .sort((a, b) => b.compat.total - a.compat.total || b.style.popularity - a.style.popularity)
    .slice(0, limit);
}

export function alternatives(target: Hairstyle, styles: Hairstyle[], scan: FaceScan | null, prefs: Preferences | null, limit = 4) {
  return styles
    .filter((s) => s.id !== target.id && (s.category_id === target.category_id || s.tags.some((t) => target.tags.includes(t))))
    .map((s) => ({ style: s, compat: scoreHairstyle(s, scan, prefs) }))
    .sort((a, b) => b.compat.total - a.compat.total)
    .slice(0, limit);
}

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const dedupe = (a: string[]) => [...new Set(a)];
