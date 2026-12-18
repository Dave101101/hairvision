import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AlertCircle, ArrowLeft, CheckCircle2, Flag, Heart, MapPin, ScanFace, Wand2 } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { StyleArt } from '@/components/StyleArt';
import { StyleCard } from '@/components/StyleCard';
import { Button, ButtonLink, ScoreRing } from '@/components/ui';
import { ReportDialog } from '@/components/ReportDialog';
import { alternatives, scoreHairstyle } from '@/lib/compatibility';
import { CATALOG_LABEL, LENGTH_LABEL, MAINT_LABEL, TEXTURE_LABEL } from '@/lib/types';
import { cn } from '@/lib/cn';
import NotFound from './NotFound';

export default function StyleDetail() {
  const { slug } = useParams();
  const { hairstyles, categories, latestScan, isFavourite, toggleFavourite } = useAppData();
  const { profile, user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [report, setReport] = useState(false);
  const style = hairstyles.find((h) => h.slug === slug);
  const compat = useMemo(() => (style ? scoreHairstyle(style, latestScan, profile?.preferences ?? null) : null), [style, latestScan, profile]);
  const alts = useMemo(() => (style ? alternatives(style, hairstyles, latestScan, profile?.preferences ?? null) : []), [style, hairstyles, latestScan, profile]);
  if (!style || !compat) return <NotFound />;
  const cat = categories.find((c) => c.id === style.category_id);
  const fav = isFavourite(style.id);

  return (
    <div>
      <button onClick={() => navigate(-1)} className="mb-5 flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-text"><ArrowLeft className="size-4" />Back</button>
      <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr]">
        <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="relative aspect-[4/5] overflow-hidden rounded-[2rem] shadow-xl lg:sticky lg:top-8">
          <StyleArt style={style} />
          {style.image_url?.includes('/hairstyle-images/ai-') && <span className="absolute bottom-3 right-3 rounded-full bg-black/50 px-2.5 py-1 text-[10px] font-medium text-white/85 backdrop-blur">AI sample model</span>}
          {!style.image_url && <p className="absolute inset-x-4 bottom-4 rounded-2xl bg-black/45 p-3 text-xs text-white/80 backdrop-blur">Silhouette illustration. A reference photograph can be added by an administrator.</p>}
        </motion.div>
        <div className="space-y-6">
          <div>
            <div className="flex flex-wrap gap-2">
              {cat && <Link to={`/app/styles?category=${cat.slug}`} className="chip hover:text-text">{cat.name}</Link>}
              <span className="chip">{CATALOG_LABEL[style.catalog]}</span>
              {style.region && <span className="chip"><MapPin className="size-3" />{style.region}</span>}
            </div>
            <h1 className="mt-4 text-4xl font-light md:text-5xl">{style.name}</h1>
            <p className="mt-3 text-lg text-muted">{style.description}</p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[['Length', LENGTH_LABEL[style.length]], ['Texture', TEXTURE_LABEL[style.texture]], ['Upkeep', MAINT_LABEL[style.maintenance]]].map(([k, v]) => (
              <div key={k} className="card p-4"><p className="text-xs text-muted">{k}</p><p className="mt-1 font-semibold">{v}</p></div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <ButtonLink to={`/app/studio?style=${style.slug}`} variant="gold" size="lg" icon={<Wand2 className="size-4" />}>Try this style on me</ButtonLink>
            <Button variant="secondary" size="lg" icon={<Heart className={cn('size-4', fav && 'fill-rose text-rose')} />} onClick={async () => {
              const r = await toggleFavourite(style.id);
              if (r.error) toast(r.error, 'error'); else toast(r.added ? 'Saved to favourites' : 'Removed from favourites', 'success');
            }}>{fav ? 'Saved' : 'Save'}</Button>
          </div>

          <div className="card p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl">Compatibility</h2>
                <p className="mt-1 text-xs text-muted">A styling guide based on proportions and your preferences — not a rating of how you look.</p>
              </div>
              <ScoreRing value={compat.total} size={76} label="Overall compatibility" />
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3"><ScoreRing value={compat.face} size={52} label="Face compatibility" /><div><p className="text-sm font-semibold">Face shape</p><p className="text-xs text-muted">{latestScan ? `vs. ${latestScan.face_shape} estimate` : 'Scan to unlock'}</p></div></div>
              <div className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3"><ScoreRing value={compat.style} size={52} label="Style suitability" /><div><p className="text-sm font-semibold">Suitability</p><p className="text-xs text-muted">Your preferences</p></div></div>
            </div>
            <ul className="mt-5 space-y-2 text-sm">
              {compat.reasons.map((r) => <li key={r} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" />{r}</li>)}
              {compat.cautions.map((r) => <li key={r} className="flex gap-2 text-muted"><AlertCircle className="mt-0.5 size-4 shrink-0 text-accent" />{r}</li>)}
            </ul>
            {!latestScan && <ButtonLink to="/app/scan" variant="secondary" size="sm" className="mt-4" icon={<ScanFace className="size-4" />}>Scan my face</ButtonLink>}
          </div>

          {style.tags.length > 0 && <div className="flex flex-wrap gap-2">{style.tags.map((t) => <Link key={t} to={`/app/styles?q=${encodeURIComponent(t)}`} className="chip hover:text-text">#{t}</Link>)}</div>}
          {user && <button onClick={() => setReport(true)} className="flex items-center gap-1.5 text-xs text-muted hover:text-text"><Flag className="size-3.5" />Report an issue with this style</button>}
        </div>
      </div>

      {alts.length > 0 && (
        <section className="mt-14">
          <h2 className="mb-4 text-2xl">You might also like</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{alts.map(({ style: s, compat: c }) => <StyleCard key={s.id} style={s} score={c.total} />)}</div>
        </section>
      )}
      <ReportDialog open={report} onClose={() => setReport(false)} hairstyleId={style.id.startsWith('local-') ? undefined : style.id} defaultReason="catalogue_error" />
    </div>
  );
}
