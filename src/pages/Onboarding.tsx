import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, ImagePlus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui';
import { Logo } from '@/components/Logo';
import type { CatalogPref, HairLength, HairTexture, Maintenance, Preferences } from '@/lib/types';
import { fileToImage, resizeToDataUrl, dataUrlToBlob } from '@/lib/image';
import { cn } from '@/lib/cn';

const STEPS = ['Welcome', 'Catalogue', 'Your hair', 'Preferences', 'Photo'];

export default function Onboarding() {
  const { profile, updateProfile, user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(profile?.display_name ?? '');
  const [catalog, setCatalog] = useState<CatalogPref>(profile?.catalog_preference ?? 'all');
  const [prefs, setPrefs] = useState<Preferences>(profile?.preferences ?? {});
  const [avatar, setAvatar] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const toggle = <K extends 'lengths' | 'maintenance' | 'vibes' | 'textures'>(key: K, v: string) => {
    setPrefs((p) => {
      const cur = (p[key] as string[] | undefined) ?? [];
      return { ...p, [key]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] };
    });
  };

  const finish = async () => {
    if (!user) return;
    setBusy(true);
    let avatar_path = profile?.avatar_path ?? null;
    if (avatar) {
      const path = `${user.id}/avatar.jpg`;
      const { error } = await supabase.storage.from('avatars').upload(path, await dataUrlToBlob(avatar), { upsert: true, contentType: 'image/jpeg' });
      if (error) toast('Profile photo could not be uploaded: ' + error.message, 'error'); else avatar_path = path;
    }
    const { error } = await updateProfile({ display_name: name || null, catalog_preference: catalog, preferences: prefs, avatar_path, onboarded: true });
    setBusy(false);
    if (error) return toast(error, 'error');
    toast('Your studio is ready ✨', 'success');
    navigate('/app', { replace: true });
  };

  const next = () => (step < STEPS.length - 1 ? setStep(step + 1) : finish());

  return (
    <div className="safe-top safe-x mx-auto flex min-h-dvh max-w-2xl flex-col px-4 py-6 sm:px-6">
      <div className="flex items-center justify-between"><Logo to="/" /><button onClick={finish} className="text-sm font-semibold text-muted hover:text-text">Skip for now</button></div>
      <div className="mt-8 flex gap-1.5">{STEPS.map((s, i) => <div key={s} className={cn('h-1 flex-1 rounded-full transition', i <= step ? 'gold-bg' : 'bg-line')} />)}</div>
      <p className="mt-3 text-xs font-semibold uppercase tracking-[.2em] text-muted">Step {step + 1} of {STEPS.length} · {STEPS[step]}</p>

      <div className="flex-1 py-8">
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.3 }}>
            {step === 0 && (
              <div>
                <h1 className="text-4xl font-light sm:text-5xl">Welcome to <span className="gold-text">HairVision</span>.</h1>
                <p className="mt-3 text-muted">A few quick questions help us tailor your catalogue and recommendations. Everything is optional.</p>
                <label className="mt-8 block"><span className="label">What should we call you?</span>
                  <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" maxLength={80} autoFocus />
                </label>
              </div>
            )}
            {step === 1 && (
              <div>
                <h2 className="text-3xl font-light sm:text-4xl">Which catalogue would you like to start with?</h2>
                <p className="mt-2 text-muted">This only changes what you see first. You can browse every style anytime.</p>
                <div className="mt-8 grid gap-3 sm:grid-cols-3">
                  {([['all', 'Show me everything', 'All styles, no filter'], ['men', "Men's styles", 'Fades, tapers, waves, locs'], ['women', "Women's styles", 'Braids, wigs, natural, heritage']] as const).map(([v, t, d]) => (
                    <Choice key={v} active={catalog === v} onClick={() => setCatalog(v)} title={t} desc={d} />
                  ))}
                </div>
              </div>
            )}
            {step === 2 && (
              <div>
                <h2 className="text-3xl font-light sm:text-4xl">Tell us about your natural hair</h2>
                <p className="mt-2 text-muted">Used to explain which styles work with your texture or need extensions.</p>
                <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {(['straight', 'wavy', 'curly', 'coily'] as HairTexture[]).map((t) => (
                    <Choice key={t} active={prefs.natural_texture === t} onClick={() => setPrefs((p) => ({ ...p, natural_texture: p.natural_texture === t ? undefined : t }))} title={t === 'coily' ? 'Coily / Kinky' : t[0].toUpperCase() + t.slice(1)} desc={{ straight: 'Type 1', wavy: 'Type 2', curly: 'Type 3', coily: 'Type 4 (4A–4C)' }[t as 'straight']} />
                  ))}
                </div>
              </div>
            )}
            {step === 3 && (
              <div className="space-y-8">
                <div>
                  <h2 className="text-3xl font-light sm:text-4xl">What are you looking for?</h2>
                  <p className="mt-2 text-muted">Pick as many as you like.</p>
                </div>
                <Group title="Length">{(['short', 'medium', 'long', 'very_long'] as HairLength[]).map((l) => <Pill key={l} active={!!prefs.lengths?.includes(l)} onClick={() => toggle('lengths', l)}>{l.replace('_', ' ')}</Pill>)}</Group>
                <Group title="Maintenance you’re happy with">{(['low', 'medium', 'high'] as Maintenance[]).map((m) => <Pill key={m} active={!!prefs.maintenance?.includes(m)} onClick={() => toggle('maintenance', m)}>{m}</Pill>)}</Group>
                <Group title="Vibes">{['protective', 'clean', 'bold', 'natural', 'heritage', 'office', 'owambe', 'boho', 'sleek'].map((v) => <Pill key={v} active={!!prefs.vibes?.includes(v)} onClick={() => toggle('vibes', v)}>{v}</Pill>)}</Group>
              </div>
            )}
            {step === 4 && (
              <div>
                <h2 className="text-3xl font-light sm:text-4xl">Add a profile photo?</h2>
                <p className="mt-2 text-muted">Optional. Stored privately and only visible to you. You’ll choose a photo for transformations separately in the studio.</p>
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={async (e) => {
                  const f = e.target.files?.[0]; if (!f) return;
                  try { const img = await fileToImage(f); setAvatar(resizeToDataUrl(img as HTMLImageElement & { width: number; height: number }, 512, 'image/jpeg', 0.88)); } catch { toast('Could not read that image', 'error'); }
                }} />
                <button onClick={() => fileRef.current?.click()} className="card mt-8 grid size-44 place-items-center overflow-hidden rounded-full border-dashed">
                  {avatar ? <img src={avatar} alt="Profile preview" className="size-full object-cover" /> : <span className="flex flex-col items-center gap-2 text-sm text-muted"><ImagePlus className="size-7 text-accent" />Choose photo</span>}
                </button>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="safe-bottom sticky bottom-0 flex items-center justify-between gap-3 bg-bg/90 py-4 backdrop-blur">
        <Button variant="ghost" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0} icon={<ArrowLeft className="size-4" />}>Back</Button>
        <Button variant="gold" onClick={next} loading={busy}>{step === STEPS.length - 1 ? <>Enter the studio <Check className="size-4" /></> : <>Continue <ArrowRight className="size-4" /></>}</Button>
      </div>
    </div>
  );
}

function Choice({ active, onClick, title, desc }: { active: boolean; onClick: () => void; title: string; desc?: string }) {
  return (
    <button onClick={onClick} aria-pressed={active} className={cn('card relative p-5 text-left transition', active ? 'border-accent ring-4 ring-[var(--glow)]' : 'hover:border-muted/40')}>
      {active && <span className="absolute right-3 top-3 grid size-6 place-items-center rounded-full gold-bg text-[#1a120b]"><Check className="size-3.5" /></span>}
      <p className="font-display text-lg">{title}</p>
      {desc && <p className="mt-1 text-sm text-muted">{desc}</p>}
    </button>
  );
}
function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return <div><p className="label">{title}</p><div className="flex flex-wrap gap-2">{children}</div></div>;
}
function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button onClick={onClick} aria-pressed={active} className={cn('rounded-full border px-4 py-2 text-sm font-semibold capitalize transition', active ? 'border-transparent bg-text text-bg' : 'border-line bg-surface text-muted hover:text-text')}>{children}</button>;
}
