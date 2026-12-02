import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Info, ScanFace, Wand2 } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { useAuth } from '@/context/AuthContext';
import { recommend } from '@/lib/compatibility';
import { SHAPE_INFO } from '@/lib/faceAnalysis';
import { StyleArt } from '@/components/StyleArt';
import { ButtonLink, PageHeader, ScoreRing, Segmented } from '@/components/ui';

export default function Recommendations() {
  const { hairstyles, latestScan } = useAppData();
  const { profile } = useAuth();
  const [cat, setCat] = useState<'all' | 'men' | 'women'>(profile?.catalog_preference ?? 'all');
  const recs = useMemo(() => recommend(hairstyles.filter((h) => cat === 'all' || h.catalog === cat || h.catalog === 'unisex'), latestScan, profile?.preferences ?? null, 18), [hairstyles, cat, latestScan, profile]);

  return (
    <div>
      <PageHeader eyebrow="Recommended for you" title="Styles that suit you" subtitle="Ranked by face-shape compatibility and your preferences. Tap any style to see exactly why."
        actions={<Segmented value={cat} onChange={setCat} options={[{ value: 'all', label: 'All' }, { value: 'men', label: 'Men' }, { value: 'women', label: 'Women' }]} />} />
      <div className="mb-6 grid gap-3 md:grid-cols-2">
        <div className="card flex items-center gap-4 p-5">
          <div className="grid size-12 place-items-center rounded-2xl bg-surface-2 text-accent"><ScanFace className="size-6" /></div>
          <div className="flex-1">
            {latestScan ? <><p className="font-semibold">Face shape estimate: {SHAPE_INFO[latestScan.face_shape].title}</p><p className="text-sm text-muted">{SHAPE_INFO[latestScan.face_shape].tips}</p></> : <><p className="font-semibold">No face scan yet</p><p className="text-sm text-muted">Scores currently use your preferences only.</p></>}
          </div>
          <ButtonLink to="/app/scan" size="sm" variant="secondary">{latestScan ? 'Rescan' : 'Scan'}</ButtonLink>
        </div>
        <div className="card flex gap-3 p-5 text-sm text-muted"><Info className="mt-0.5 size-5 shrink-0 text-accent" />Scores out of 100 describe how well a style’s shape and upkeep fit your proportions and stated preferences. They are styling guidance — never a judgement of beauty or attractiveness.</div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {recs.map(({ style, compat }, i) => (
          <div key={style.id} className="card flex gap-4 p-3">
            <Link to={`/app/styles/${style.slug}`} className="relative w-28 shrink-0 overflow-hidden rounded-2xl sm:w-36"><StyleArt style={style} showBadge={false} className="aspect-[4/5]" /><span className="absolute left-2 top-2 grid size-7 place-items-center rounded-full bg-white/90 text-xs font-bold text-[#1a120b]">{i + 1}</span></Link>
            <div className="min-w-0 flex-1 py-1">
              <div className="flex items-start justify-between gap-2">
                <Link to={`/app/styles/${style.slug}`} className="font-display text-xl leading-tight hover:underline">{style.name}</Link>
                <ScoreRing value={compat.total} size={52} label="Compatibility" />
              </div>
              <p className="mt-1 text-xs text-muted">Face {compat.face ?? '—'} · Suitability {compat.style}</p>
              <ul className="mt-2 space-y-1 text-xs">
                {compat.reasons.slice(0, 2).map((r) => <li key={r} className="flex gap-1.5"><CheckCircle2 className="size-3.5 shrink-0 text-emerald-500" />{r}</li>)}
                {compat.cautions.slice(0, 1).map((r) => <li key={r} className="flex gap-1.5 text-muted"><AlertCircle className="size-3.5 shrink-0 text-accent" />{r}</li>)}
              </ul>
              <ButtonLink to={`/app/studio?style=${style.slug}`} size="sm" variant="ghost" className="mt-2 -ml-3" icon={<Wand2 className="size-4" />}>Try it on</ButtonLink>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
