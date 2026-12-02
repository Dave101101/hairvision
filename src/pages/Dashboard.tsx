import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Clock, Coins, Heart, Palette, ScanFace, Settings, Sparkles, User2, Users, Wand2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useAppData } from '@/context/AppDataContext';
import { recommend } from '@/lib/compatibility';
import { useGenerations } from '@/lib/useGenerations';
import { StyleCard } from '@/components/StyleCard';
import { ButtonLink, EmptyState } from '@/components/ui';
import { SHAPE_INFO } from '@/lib/faceAnalysis';
import { timeAgo } from '@/lib/cn';

export default function Dashboard() {
  const { profile } = useAuth();
  const { hairstyles, latestScan, favourites, credits } = useAppData();
  const { items: recent, loading } = useGenerations(4);
  const pref = profile?.catalog_preference ?? 'all';
  const pool = useMemo(() => hairstyles.filter((h) => pref === 'all' || h.catalog === pref || h.catalog === 'unisex'), [hairstyles, pref]);
  const recs = useMemo(() => recommend(pool, latestScan, profile?.preferences ?? null, 6), [pool, latestScan, profile]);
  const favStyles = favourites.map((f) => hairstyles.find((h) => h.id === f.hairstyle_id)).filter(Boolean).slice(0, 6) as typeof hairstyles;
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const actions = [
    { to: '/app/studio', icon: Wand2, title: 'Start a transformation', desc: 'Upload or snap a photo and try a style', gold: true },
    { to: '/app/scan', icon: ScanFace, title: 'Face scanner', desc: latestScan ? `Last result: ${SHAPE_INFO[latestScan.face_shape].title}` : 'Estimate your face shape' },
    { to: '/app/styles?catalog=men', icon: User2, title: "Men's hairstyles", desc: 'Fades, tapers, waves & more' },
    { to: '/app/styles?catalog=women', icon: Users, title: "Women's hairstyles", desc: 'Braids, wigs, natural & heritage' },
    { to: '/app/colour', icon: Palette, title: 'Hair colour studio', desc: 'Burgundy, copper, platinum…' },
    { to: '/app/credits', icon: Coins, title: `${credits ?? 0} credits`, desc: 'Top up to create more looks' },
    { to: '/app/settings', icon: Settings, title: 'Profile settings', desc: 'Preferences & privacy' },
  ];

  return (
    <div className="space-y-12">
      <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-[2rem] bg-[#0d0b0a] p-6 text-[#f6efe7] sm:p-10">
        <div className="absolute inset-0 bg-[radial-gradient(70%_120%_at_100%_0%,rgba(226,178,115,.28),transparent)]" />
        <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm text-white/60">{greet}{profile?.display_name ? `, ${profile.display_name}` : ''}</p>
            <h1 className="mt-2 max-w-xl text-4xl font-light sm:text-5xl">Ready for your <span className="gold-text italic">next look</span>?</h1>
            <p className="mt-3 max-w-md text-white/60">Pick a style, upload a photo and preview it in seconds.</p>
          </div>
          <ButtonLink to="/app/studio" variant="gold" size="lg" icon={<Wand2 className="size-4" />}>Open the studio</ButtonLink>
        </div>
      </motion.section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {actions.map(({ to, icon: I, title, desc, gold }, i) => (
          <motion.div key={to} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <Link to={to} className="card group flex h-full flex-col gap-4 p-5 transition hover:-translate-y-0.5 hover:shadow-lg">
              <span className={gold ? 'grid size-11 place-items-center rounded-2xl gold-bg text-[#1a120b]' : 'grid size-11 place-items-center rounded-2xl bg-surface-2 text-accent'}><I className="size-5" /></span>
              <span>
                <span className="block font-display text-lg leading-tight">{title}</span>
                <span className="mt-1 block text-xs text-muted sm:text-sm">{desc}</span>
              </span>
            </Link>
          </motion.div>
        ))}
      </section>

      <Section title="Recommended for you" icon={<Sparkles className="size-4" />} to="/app/recommendations" sub={latestScan ? `Based on your ${SHAPE_INFO[latestScan.face_shape].title.toLowerCase()} face-shape estimate and preferences` : 'Based on your preferences — scan your face for sharper matches'}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {recs.map(({ style, compat }) => <StyleCard key={style.id} style={style} score={compat.total} />)}
        </div>
      </Section>

      <Section title="Recently generated" icon={<Clock className="size-4" />} to="/app/history">
        {loading ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton aspect-[4/5] rounded-3xl" />)}</div>
          : recent.length === 0 ? <EmptyState icon={<Wand2 className="size-6" />} title="No transformations yet" body="Your generated looks will appear here." action={<ButtonLink to="/app/studio" variant="gold">Create your first look</ButtonLink>} />
            : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {recent.map((g) => (
                  <Link key={g.id} to={`/app/history?open=${g.id}`} className="group relative aspect-[4/5] overflow-hidden rounded-3xl bg-surface-2">
                    {g.resultUrl && <img src={g.resultUrl} alt={g.hairstyles?.name ?? 'Generated look'} className="size-full object-cover transition duration-500 group-hover:scale-105" loading="lazy" />}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 p-3 text-white">
                      <p className="truncate font-display">{g.hairstyles?.name ?? g.colour?.name ?? 'Look'}</p>
                      <p className="text-xs text-white/60">{timeAgo(g.created_at)}</p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
      </Section>

      <Section title="Favourite hairstyles" icon={<Heart className="size-4" />} to="/app/favourites">
        {favStyles.length === 0 ? <EmptyState icon={<Heart className="size-6" />} title="Nothing saved yet" body="Tap the heart on any style to build your look book." action={<ButtonLink to="/app/styles" variant="secondary">Browse hairstyles</ButtonLink>} />
          : <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">{favStyles.map((s) => <StyleCard key={s.id} style={s} />)}</div>}
      </Section>
    </div>
  );
}

function Section({ title, icon, to, sub, children }: { title: string; icon: React.ReactNode; to: string; sub?: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-2xl"><span className="text-accent">{icon}</span>{title}</h2>
          {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
        </div>
        <Link to={to} className="flex shrink-0 items-center gap-1 text-sm font-semibold text-muted hover:text-text">See all <ArrowRight className="size-4" /></Link>
      </div>
      {children}
    </section>
  );
}
