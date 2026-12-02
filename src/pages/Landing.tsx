import { motion } from 'framer-motion';
import { ArrowRight, Camera, Heart, Lock, Palette, ScanFace, ShieldCheck, Sparkles, SplitSquareHorizontal, Wand2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ButtonLink } from '@/components/ui';
import { StyleArt } from '@/components/StyleArt';
import { useAppData } from '@/context/AppDataContext';
import { HAIR_COLOURS } from '@/lib/colours';

const fade = { initial: { opacity: 0, y: 24 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: '-80px' }, transition: { duration: 0.7, ease: [0.22, 1, 0.36, 1] } };

export default function Landing() {
  const { hairstyles, categories } = useAppData();
  const showcase = ['ghana-weaving', 'skin-fade', 'knotless-braids', 'medium-locs', 'shuku', 'afro', 'bone-straight', '360-waves']
    .map((s) => hairstyles.find((h) => h.slug === s)).filter(Boolean) as typeof hairstyles;
  const marquee = hairstyles.slice(0, 28).map((h) => h.name);

  return (
    <main className="overflow-x-clip">
      {/* HERO */}
      <section className="relative">
        <div className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute left-1/2 top-[-20%] h-[640px] w-[900px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,var(--glow),transparent)]" />
        </div>
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 pb-16 pt-12 sm:px-6 md:pt-20 lg:grid-cols-[1.05fr_1fr] lg:pb-24">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}>
            <span className="chip mb-6"><Sparkles className="size-3.5 text-accent" /> AI hairstyle studio · {hairstyles.length}+ styles</span>
            <h1 className="text-[2.75rem] font-light leading-[1.02] sm:text-6xl lg:text-7xl">
              See your next look <em className="gold-text font-normal not-italic sm:italic">before</em> the chair.
            </h1>
            <p className="mt-6 max-w-xl text-lg text-muted">
              Scan your face, discover styles that suit you and preview realistic AI transformations — from skin fades and 360 waves to Ghana weaving, Shuku and knotless braids.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink to="/auth?mode=signup" variant="gold" size="lg">Start your transformation <ArrowRight className="size-4" /></ButtonLink>
              <ButtonLink to="/app/scan" variant="secondary" size="lg" icon={<ScanFace className="size-4" />}>Try the face scanner</ButtonLink>
            </div>
            <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-3 text-sm text-muted">
              <span className="flex items-center gap-2"><ShieldCheck className="size-4 text-accent" />Private by default</span>
              <span className="flex items-center gap-2"><ScanFace className="size-4 text-accent" />On-device face scan</span>
              <span className="flex items-center gap-2"><Heart className="size-4 text-accent" />Built for every texture</span>
            </div>
          </motion.div>

          {/* Collage */}
          <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1, delay: 0.15 }} className="relative mx-auto w-full max-w-lg">
            <div className="grid grid-cols-3 gap-3">
              {showcase.slice(0, 6).map((s, i) => (
                <motion.div key={s.id} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: i % 3 === 1 ? 28 : 0 }} transition={{ delay: 0.2 + i * 0.08, duration: 0.8 }}
                  className="relative aspect-[3/4] overflow-hidden rounded-3xl shadow-xl ring-1 ring-black/5">
                  <StyleArt style={s} showBadge={false} />
                  <span className="absolute inset-x-2 bottom-2 truncate rounded-full bg-black/45 px-2 py-1 text-center text-[11px] font-semibold text-white backdrop-blur">{s.name}</span>
                </motion.div>
              ))}
            </div>
            <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.9 }}
              className="card absolute -bottom-8 -left-4 w-56 p-4 shadow-2xl sm:-left-10">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">Face scan</p>
              <p className="mt-1 font-display text-2xl">Oval <span className="text-sm font-sans text-muted">· estimate</span></p>
              <div className="mt-3 space-y-1.5">
                {[['Length', 82], ['Cheekbones', 100], ['Jaw', 78]].map(([k, v]) => (
                  <div key={k} className="flex items-center gap-2 text-xs"><span className="w-20 text-muted">{k}</span><span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2"><span className="block h-full gold-bg" style={{ width: `${v}%` }} /></span></div>
                ))}
              </div>
              <p className="mt-3 text-[10px] text-muted">Sample report layout</p>
            </motion.div>
          </motion.div>
        </div>

        {/* Marquee */}
        <div className="relative border-y border-line bg-surface/50 py-4">
          <div className="flex w-max animate-[marquee_60s_linear_infinite] gap-8 whitespace-nowrap font-display text-lg text-muted">
            {[...marquee, ...marquee].map((n, i) => <span key={i} className="flex items-center gap-8">{n}<span className="text-accent">✦</span></span>)}
          </div>
          <style>{`@keyframes marquee { from { transform: translateX(0) } to { transform: translateX(-50%) } }`}</style>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-20 sm:px-6 md:py-28">
        <motion.div {...fade} className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[.2em] text-accent">How it works</p>
          <h2 className="mt-3 text-4xl font-light md:text-5xl">Three steps to your next signature look.</h2>
        </motion.div>
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {[
            { icon: Camera, t: 'Scan or upload', d: 'Open your front camera with live lighting and position guidance, or upload a favourite photo.' },
            { icon: ScanFace, t: 'Understand your face', d: 'MediaPipe maps 478 facial landmarks on your device to estimate face shape and proportions.' },
            { icon: Wand2, t: 'Transform', d: 'Pick a style or colour and generate a realistic preview that keeps your face exactly you.' },
          ].map(({ icon: I, t, d }, i) => (
            <motion.div key={t} {...fade} transition={{ ...fade.transition, delay: i * 0.1 }} className="card relative overflow-hidden p-7">
              <span className="absolute right-6 top-4 font-display text-7xl font-light text-line">{i + 1}</span>
              <div className="grid size-12 place-items-center rounded-2xl gold-bg text-[#1a120b]"><I className="size-5" /></div>
              <h3 className="mt-6 text-2xl">{t}</h3>
              <p className="mt-2 text-muted">{d}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* BENTO */}
      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 md:pb-28">
        <div className="grid gap-4 md:grid-cols-6">
          <motion.div {...fade} className="card grain relative overflow-hidden p-7 md:col-span-4 md:row-span-2">
            <p className="text-xs font-semibold uppercase tracking-[.2em] text-accent">The catalogue</p>
            <h3 className="mt-3 max-w-md text-3xl md:text-4xl">Rooted in African hair culture. Ready for the world.</h3>
            <p className="mt-3 max-w-md text-muted">{categories.length} collections spanning barbershop fades, Nigerian heritage styles like Irun Kiko, Koroba and Eko Bridge, protective braids, wigs and natural hair.</p>
            <div className="mt-6 flex flex-wrap gap-2">
              {categories.slice(0, 10).map((c) => <Link key={c.id} to={`/app/styles?category=${c.slug}`} className="chip hover:border-accent hover:text-text">{c.name}</Link>)}
            </div>
            <div className="mt-8 grid grid-cols-4 gap-2 sm:grid-cols-6">
              {hairstyles.filter((h) => h.region).slice(0, 6).map((s) => (
                <div key={s.id} className="aspect-square overflow-hidden rounded-2xl"><StyleArt style={s} showBadge={false} /></div>
              ))}
            </div>
          </motion.div>
          <motion.div {...fade} className="card p-7 md:col-span-2">
            <Palette className="size-6 text-accent" />
            <h3 className="mt-4 text-2xl">Hair Colour Studio</h3>
            <p className="mt-2 text-sm text-muted">Try burgundy, copper, platinum or any custom shade while keeping your texture.</p>
            <div className="mt-5 flex -space-x-2">
              {HAIR_COLOURS.map((c) => <span key={c.id} title={c.name} className="size-8 rounded-full ring-2 ring-surface" style={{ background: c.swatch }} />)}
            </div>
          </motion.div>
          <motion.div {...fade} className="card p-7 md:col-span-2">
            <SplitSquareHorizontal className="size-6 text-accent" />
            <h3 className="mt-4 text-2xl">Before & after</h3>
            <p className="mt-2 text-sm text-muted">Drag to compare, go full-screen, and download with an elegant D³ signature.</p>
          </motion.div>
          <motion.div {...fade} id="privacy" className="card scroll-mt-24 p-7 md:col-span-3">
            <Lock className="size-6 text-accent" />
            <h3 className="mt-4 text-2xl">Your face, your data</h3>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              <li>• Face landmarks are processed locally in your browser.</li>
              <li>• Results are stored privately; originals only if you choose.</li>
              <li>• Delete any photo — or everything — in one tap.</li>
            </ul>
          </motion.div>
          <motion.div {...fade} className="card p-7 md:col-span-3">
            <Sparkles className="size-6 text-accent" />
            <h3 className="mt-4 text-2xl">Recommendations that explain themselves</h3>
            <p className="mt-2 text-sm text-muted">Compatibility scores out of 100 with clear reasons — based on proportions and your preferences, never on “attractiveness”.</p>
          </motion.div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 pb-24 sm:px-6">
        <motion.div {...fade} className="relative mx-auto max-w-6xl overflow-hidden rounded-[2.5rem] bg-[#0d0b0a] px-6 py-16 text-center text-[#f6efe7] md:py-24">
          <div className="absolute inset-0 bg-[radial-gradient(60%_80%_at_50%_0%,rgba(226,178,115,.25),transparent)]" />
          <div className="relative">
            <h2 className="mx-auto max-w-2xl text-4xl font-light md:text-6xl">Walk in knowing <span className="gold-text italic">exactly</span> what you want.</h2>
            <p className="mx-auto mt-4 max-w-lg text-white/60">Save looks, build a reference board and show your barber or stylist the result.</p>
            <ButtonLink to="/auth?mode=signup" variant="gold" size="lg" className="mt-8">Create your free account <ArrowRight className="size-4" /></ButtonLink>
          </div>
        </motion.div>
      </section>
    </main>
  );
}
