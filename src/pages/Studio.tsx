import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Coins, Download, Flag, Maximize2, Palette, RefreshCw, Search, Settings2, Sparkles, SplitSquareHorizontal, Wand2, X } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { PhotoInput } from '@/components/PhotoInput';
import { useFaceConsent } from '@/components/Consent';
import { CompareSlider } from '@/components/CompareSlider';
import { StyleCard } from '@/components/StyleCard';
import { Modal } from '@/components/Modal';
import { ReportDialog } from '@/components/ReportDialog';
import { ConfigNotice } from '@/components/ConfigNotice';
import { Button, PageHeader, Segmented, Toggle } from '@/components/ui';
import { ApiError, generateTransformation, getProviderStatus, type GenerateResult, type ProviderStatus } from '@/lib/api';
import { HAIR_COLOURS, type HairColour } from '@/lib/colours';
import { recommend, scoreHairstyle } from '@/lib/compatibility';
import { watermarkImage } from '@/lib/watermark';
import { downloadBlob } from '@/lib/image';
import type { Hairstyle } from '@/lib/types';
import { cn } from '@/lib/cn';

const STAGES = ['Uploading your photo securely', 'Mapping hair and face regions', 'Styling the new look', 'Matching light and texture', 'Final touches'];

export default function Studio({ mode: initialMode = 'style' }: { mode?: 'style' | 'colour' }) {
  const { hairstyles, latestScan, photo, setPhoto, watermark, credits, setCredits } = useAppData();
  const { profile, isAdmin } = useAuth();
  const toast = useToast();
  const consent = useFaceConsent();
  const [params] = useSearchParams();
  const [mode, setMode] = useState<'style' | 'colour'>(initialMode);
  const [selected, setSelected] = useState<Hairstyle | null>(null);
  const [colour, setColour] = useState<HairColour | null>(null);
  const [customHex, setCustomHex] = useState('#7b3f61');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'for-you' | 'men' | 'women' | 'all'>('for-you');
  const [status, setStatus] = useState<ProviderStatus | null>(null);
  const [statusError, setStatusError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<GenerateResult | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [keepOriginal, setKeepOriginal] = useState(false);
  const [view, setView] = useState<'slider' | 'side'>('slider');
  const [fullscreen, setFullscreen] = useState(false);
  const [report, setReport] = useState(false);
  const timer = useRef<number>();

  useEffect(() => setMode(initialMode), [initialMode]);
  useEffect(() => {
    const slug = params.get('style');
    if (slug) { const s = hairstyles.find((h) => h.slug === slug); if (s) { setSelected(s); setMode('style'); } }
  }, [params, hairstyles]);
  useEffect(() => { setKeepOriginal(!!profile?.keep_originals); }, [profile?.keep_originals]);

  const { refreshCredits: refreshBalance } = useAppData();
  const loadStatus = useCallback(() => {
    getProviderStatus().then((s) => { setStatus(s); setStatusError(null); }).catch((e) => setStatusError(e));
  }, []);
  useEffect(loadStatus, [loadStatus]);

  const pool = useMemo(() => {
    const ql = query.trim().toLowerCase();
    let list = hairstyles;
    if (filter === 'men' || filter === 'women') list = list.filter((h) => h.catalog === filter || h.catalog === 'unisex');
    if (ql) list = list.filter((h) => h.name.toLowerCase().includes(ql) || h.tags.some((t) => t.includes(ql)));
    if (filter === 'for-you' && !ql) {
      const pref = profile?.catalog_preference ?? 'all';
      return recommend(list.filter((h) => pref === 'all' || h.catalog === pref || h.catalog === 'unisex'), latestScan, profile?.preferences ?? null, 24).map((r) => r.style);
    }
    return list.slice(0, 80);
  }, [hairstyles, query, filter, latestScan, profile]);

  const chosenColour = colour?.id === 'custom' ? { ...colour, hex: customHex } : colour;
  const canGenerate = !!photo && (mode === 'style' ? !!selected : !!chosenColour) && !busy;
  const configured = status?.configured;
  const remaining = status ? Math.max(0, status.usage.limits.daily_per_user - status.usage.today) : null;

  const generate = () => consent.request(async () => {
    if (!photo) return;
    if (mode === 'style' && selected?.id.startsWith('local-')) {
      setError(new ApiError('The hairstyle catalogue isn’t in the database yet. An administrator needs to run the seed migration.', 'CATALOG_OFFLINE'));
      return;
    }
    setBusy(true); setError(null); setResult(null); setStage(0); setElapsed(0);
    const t0 = Date.now();
    timer.current = window.setInterval(() => {
      const s = (Date.now() - t0) / 1000;
      setElapsed(s);
      setStage(Math.min(STAGES.length - 1, Math.floor(s / 4.5)));
    }, 250);
    try {
      const res = await generateTransformation({
        image: photo,
        hairstyleId: mode === 'style' ? selected!.id : undefined,
        colour: chosenColour ? { name: chosenColour.name, hex: chosenColour.hex } : undefined,
        keepOriginal,
      });
      setResult(res);
      setStatus((s) => (s ? { ...s, usage: res.usage, credits: res.credits ?? s.credits } : s));
      if (res.credits) setCredits(res.credits.balance);
      toast('Your new look is ready ✨', 'success');
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError((e as Error).message));
      refreshBalance();
      if ((e as ApiError).code?.startsWith('LIMIT')) loadStatus();
    } finally {
      clearInterval(timer.current);
      setBusy(false);
    }
  });

  const download = async () => {
    if (!result) return;
    try {
      const blob = await watermarkImage(result.resultUrl, watermark);
      const name = (selected?.slug ?? chosenColour?.id ?? 'look').replace(/[^a-z0-9-]/gi, '');
      downloadBlob(blob, `hairvision-${name}-${result.id.slice(0, 6)}.jpg`);
    } catch {
      toast('Download failed. Please try again.', 'error');
    }
  };

  const label = mode === 'style' ? selected?.name : chosenColour?.name;
  const charged = status?.credits?.charged ?? false;
  const outOfCredits = charged && (credits ?? 0) < 1;

  return (
    <div>
      {consent.dialog}
      <PageHeader eyebrow={mode === 'style' ? 'Transformation studio' : 'Hair colour studio'} title={mode === 'style' ? 'Try a new hairstyle' : 'Try a new hair colour'}
        subtitle={mode === 'style' ? 'Choose a photo and a style. Your face stays exactly yours — only the hair changes.' : 'Keep your cut and texture — just change the shade.'}
        actions={<Segmented value={mode} onChange={(m) => { setMode(m); setResult(null); setError(null); }} options={[{ value: 'style', label: <span className="flex items-center gap-1.5"><Wand2 className="size-4" />Style</span> }, { value: 'colour', label: <span className="flex items-center gap-1.5"><Palette className="size-4" />Colour</span> }]} />} />

      {/* Provider status */}
      {statusError && (
        <div className="mb-6"><ConfigNotice title="AI service unavailable"><p>{statusError.message}</p></ConfigNotice></div>
      )}
      {status && !configured && (
        <div className="mb-6">
          <ConfigNotice title="AI transformations aren’t configured yet">
            <p>The studio is connected to <b>{status.providerLabel}</b>, but the server is missing: <code className="rounded bg-surface-2 px-1">{status.missing.join(', ')}</code>. No fake previews are shown — generation will be enabled as soon as the key is added.</p>
            {isAdmin ? <p>Set it with <code className="rounded bg-surface-2 px-1">supabase secrets set …</code> — see <Link to="/admin/settings" className="underline">Admin → Settings</Link>.</p> : <p>Please check back soon.</p>}
          </ConfigNotice>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        {/* LEFT: photo / result */}
        <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          {!photo ? (
            <PhotoInput onPhoto={(d) => consent.request(() => { setPhoto(d); setResult(null); })} />
          ) : result ? (
            <div className="space-y-3">
              {view === 'slider' ? <CompareSlider before={photo} after={result.resultUrl} className="aspect-[3/4] sm:aspect-[4/3]" afterLabel={label ?? 'New look'} /> : (
                <div className="grid grid-cols-2 gap-2">
                  <figure className="relative overflow-hidden rounded-3xl bg-black"><img src={photo} alt="Original" className="aspect-[3/4] w-full object-contain" /><figcaption className="absolute left-2 top-2 rounded-full bg-black/50 px-2 py-0.5 text-xs text-white">Original</figcaption></figure>
                  <figure className="relative overflow-hidden rounded-3xl bg-black"><img src={result.resultUrl} alt={label} className="aspect-[3/4] w-full object-contain" /><figcaption className="absolute left-2 top-2 rounded-full gold-bg px-2 py-0.5 text-xs text-[#1a120b]">{label}</figcaption></figure>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button variant="gold" icon={<Download className="size-4" />} onClick={download}>Download</Button>
                <Button variant="secondary" icon={<SplitSquareHorizontal className="size-4" />} onClick={() => setView(view === 'slider' ? 'side' : 'slider')}>{view === 'slider' ? 'Side by side' : 'Slider'}</Button>
                <Button variant="secondary" icon={<Maximize2 className="size-4" />} onClick={() => setFullscreen(true)}>Full screen</Button>
                <Button variant="ghost" icon={<RefreshCw className="size-4" />} onClick={generate}>Regenerate</Button>
                <Button variant="ghost" icon={<Flag className="size-4" />} onClick={() => setReport(true)}>Report</Button>
              </div>
              <p className="text-xs text-muted">Saved privately to your <Link to="/app/history" className="underline">history</Link>. Generated by {result.provider} · {result.model} in {(result.durationMs / 1000).toFixed(1)}s. Downloads include the D³ signature.</p>
            </div>
          ) : (
            <div className="relative overflow-hidden rounded-[2rem] bg-black">
              <img src={photo} alt="Your photo" className={cn('block aspect-[3/4] w-full object-contain transition sm:aspect-[4/3]', busy && 'scale-[1.02] opacity-60 blur-[2px]')} />
              <AnimatePresence>
                {busy && (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 grid place-items-center bg-black/30 p-6">
                    <div className="w-full max-w-xs text-center text-white">
                      <div className="relative mx-auto size-20">
                        <div className="absolute inset-0 animate-spin rounded-full border-2 border-white/15 border-t-[#e2b273]" />
                        <Sparkles className="absolute inset-0 m-auto size-7 text-[#e2b273]" />
                      </div>
                      <p className="mt-5 font-display text-xl">{STAGES[stage]}…</p>
                      <div className="mt-4 h-1 overflow-hidden rounded-full bg-white/15"><div className="h-full gold-bg transition-all duration-500" style={{ width: `${Math.min(95, (elapsed / 25) * 100)}%` }} /></div>
                      <p className="mt-2 text-xs text-white/60">{elapsed.toFixed(0)}s · usually 10–30 seconds</p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              {!busy && <button onClick={() => { setPhoto(null); setResult(null); }} className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-black/50 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur hover:bg-black/70"><X className="size-3.5" />Change photo</button>}
            </div>
          )}

          {error && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="card flex min-w-0 gap-3 border-rose/40 p-4" role="alert">
              <AlertTriangle className="mt-0.5 size-5 shrink-0 text-rose" />
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-semibold">{error.code === 'PROVIDER_NOT_CONFIGURED' ? 'AI provider not configured' : error.code === 'INSUFFICIENT_CREDITS' ? 'Out of credits' : error.code?.startsWith('LIMIT') ? 'Generation limit reached' : 'Generation failed'}</p>
                <p className="mt-1 break-words text-muted [overflow-wrap:anywhere]">{error.message}</p>
                {error.code === 'INSUFFICIENT_CREDITS' && <Link to="/app/credits" className="mt-3 inline-flex items-center gap-1.5 rounded-xl gold-bg px-3 py-2 text-xs font-bold text-[#1a120b]"><Coins className="size-4" />Buy credits</Link>}
                {error.retryable && <Button size="sm" variant="secondary" className="mt-3" icon={<RefreshCw className="size-4" />} onClick={generate}>Try again</Button>}
              </div>
            </motion.div>
          )}
        </div>

        {/* RIGHT: controls */}
        <div className="space-y-5">
          {mode === 'style' ? (
            <div className="card p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between"><h2 className="text-xl">Choose a style</h2>{selected && <span className="chip">{selected.name}</span>}</div>
              <div className="relative mb-3"><Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" /><input className="input pl-10" placeholder="Search styles" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
              <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto">
                {(['for-you', 'men', 'women', 'all'] as const).map((f) => (
                  <button key={f} onClick={() => setFilter(f)} className={cn('shrink-0 rounded-full border px-3 py-1 text-xs font-semibold', filter === f ? 'border-transparent bg-text text-bg' : 'border-line text-muted')}>{{ 'for-you': 'For you', men: 'Men', women: 'Women', all: 'All' }[f]}</button>
                ))}
              </div>
              <div className="grid max-h-[460px] grid-cols-3 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-4">
                {pool.map((s) => <StyleCard key={s.id} style={s} compact selected={selected?.id === s.id} onSelect={setSelected} />)}
              </div>
              {selected && (() => { const c = scoreHairstyle(selected, latestScan, profile?.preferences ?? null); return (
                <p className="mt-3 rounded-2xl bg-surface-2 p-3 text-xs text-muted"><b className="text-text">{c.total}/100 compatibility.</b> {c.reasons[0] ?? c.cautions[0]} <Link to={`/app/styles/${selected.slug}`} className="underline">Details</Link></p>
              ); })()}
              <div className="mt-4 border-t border-line pt-4">
                <p className="label">Optional colour</p>
                <ColourPicker colour={colour} setColour={setColour} customHex={customHex} setCustomHex={setCustomHex} allowNone />
              </div>
            </div>
          ) : (
            <div className="card p-5">
              <h2 className="mb-4 text-xl">Choose a colour</h2>
              <ColourPicker colour={colour} setColour={setColour} customHex={customHex} setCustomHex={setCustomHex} />
              <p className="mt-4 text-xs text-muted">Your hairstyle, texture and curl pattern are preserved — only the shade changes.</p>
            </div>
          )}

          <div className="card space-y-4 p-5">
            <Toggle checked={keepOriginal} onChange={setKeepOriginal} disabled={!profile?.keep_originals}
              label="Keep my original for comparison"
              description={profile?.keep_originals ? 'Stored privately so History can show before & after.' : <>Turn on “Keep originals” in <Link to="/app/settings" className="underline">Settings</Link> to enable.</>} />
            {outOfCredits ? (
              <Link to="/app/credits" className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl gold-bg font-semibold text-[#1a120b]"><Coins className="size-4" />You’re out of credits — buy more</Link>
            ) : (
              <Button variant="gold" size="lg" className="w-full" disabled={!canGenerate || configured === false} loading={busy} onClick={generate} icon={<Wand2 className="size-4" />}>
                {busy ? 'Generating…' : !photo ? 'Add a photo to begin' : mode === 'style' && !selected ? 'Select a hairstyle' : mode === 'colour' && !chosenColour ? 'Select a colour' : `Generate ${label}${charged ? ' · 1 credit' : ''}`}
              </Button>
            )}
            {status && <p className="flex items-center justify-between text-xs text-muted">
              {charged ? <Link to="/app/credits" className="flex items-center gap-1 font-semibold hover:text-text"><Coins className="size-3.5 text-accent" />{credits ?? status.credits?.balance ?? 0} credits</Link> : <span>{remaining} of {status.usage.limits.daily_per_user} generations left today</span>}
              <span className="flex items-center gap-1"><Settings2 className="size-3" />{status.providerLabel}</span></p>}
          </div>
        </div>
      </div>

      <Modal open={fullscreen && !!result} onClose={() => setFullscreen(false)} bare>
        {result && photo && (
          <div className="relative h-[100dvh] w-screen bg-black p-2 sm:p-6">
            <CompareSlider before={photo} after={result.resultUrl} className="mx-auto h-full max-w-5xl" afterLabel={label ?? 'New look'} />
            <button onClick={() => setFullscreen(false)} aria-label="Close full screen" className="absolute right-4 top-4 grid size-11 place-items-center rounded-full bg-white/15 text-white backdrop-blur"><X className="size-5" /></button>
          </div>
        )}
      </Modal>
      <ReportDialog open={report} onClose={() => setReport(false)} generationId={result?.id} />
    </div>
  );
}

function ColourPicker({ colour, setColour, customHex, setCustomHex, allowNone }: { colour: HairColour | null; setColour: (c: HairColour | null) => void; customHex: string; setCustomHex: (h: string) => void; allowNone?: boolean }) {
  return (
    <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
      {allowNone && (
        <button onClick={() => setColour(null)} aria-pressed={!colour} className={cn('flex flex-col items-center gap-1.5 rounded-2xl p-2 text-[11px] font-semibold', !colour ? 'bg-surface-2 ring-2 ring-accent' : 'text-muted hover:bg-surface-2')}>
          <span className="grid size-10 place-items-center rounded-full border border-dashed border-line"><X className="size-4" /></span>Keep
        </button>
      )}
      {HAIR_COLOURS.map((c) => (
        <button key={c.id} onClick={() => setColour(c)} aria-pressed={colour?.id === c.id} className={cn('flex flex-col items-center gap-1.5 rounded-2xl p-2 text-center text-[11px] font-semibold leading-tight', colour?.id === c.id ? 'bg-surface-2 ring-2 ring-accent' : 'text-muted hover:bg-surface-2')}>
          <span className="size-10 rounded-full shadow-inner ring-1 ring-black/10" style={{ background: c.swatch }} />{c.name}
        </button>
      ))}
      <label className={cn('flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl p-2 text-[11px] font-semibold', colour?.id === 'custom' ? 'bg-surface-2 ring-2 ring-accent' : 'text-muted hover:bg-surface-2')}>
        <span className="relative size-10 overflow-hidden rounded-full ring-1 ring-black/10" style={{ background: customHex }}>
          <input type="color" value={customHex} onChange={(e) => { setCustomHex(e.target.value); setColour({ id: 'custom', name: 'Custom colour', hex: e.target.value, swatch: e.target.value }); }}
            onClick={() => setColour({ id: 'custom', name: 'Custom colour', hex: customHex, swatch: customHex })} className="absolute inset-0 size-full cursor-pointer opacity-0" aria-label="Custom colour" />
        </span>Custom
      </label>
    </div>
  );
}
