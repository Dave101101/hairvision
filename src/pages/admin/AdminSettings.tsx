import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Save, AlertTriangle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAppData } from '@/context/AppDataContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Button, PageHeader, Toggle } from '@/components/ui';
import { drawWatermark } from '@/lib/watermark';
import { getProviderStatus, type ProviderStatus } from '@/lib/api';
import { BillingSettings } from './BillingSettings';
import { DEFAULT_WATERMARK, type GenerationLimits, type WatermarkSettings } from '@/lib/types';

export default function AdminSettings() {
  const { watermark, limits, reloadSettings } = useAppData();
  const { user } = useAuth();
  const toast = useToast();
  const [wm, setWm] = useState<WatermarkSettings>(watermark);
  const [lim, setLim] = useState<GenerationLimits>(limits ?? { daily_per_user: 10, monthly_per_user: 100, global_daily: 500 });
  const [provider, setProvider] = useState<ProviderStatus | null>(null);
  const [providerErr, setProviderErr] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => setWm(watermark), [watermark]);
  useEffect(() => { if (limits) setLim(limits); }, [limits]);
  useEffect(() => { getProviderStatus().then(setProvider).catch((e) => setProviderErr(e.message)); }, []);

  useEffect(() => {
    const c = canvas.current; if (!c) return;
    const ctx = c.getContext('2d')!;
    c.width = 900; c.height = 1125;
    const g = ctx.createLinearGradient(0, 0, 900, 1125);
    g.addColorStop(0, '#6b4a35'); g.addColorStop(0.5, '#3a2a22'); g.addColorStop(1, '#a37b5c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 900, 1125);
    ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.beginPath(); ctx.ellipse(450, 520, 210, 270, 0, 0, Math.PI * 2); ctx.fill();
    document.fonts?.ready.then(() => { if (wm.enabled) drawWatermark(ctx, 900, 1125, wm); });
    if (wm.enabled) drawWatermark(ctx, 900, 1125, wm);
  }, [wm]);

  const saveKey = async (key: string, value: unknown, msg: string) => {
    const { error } = await supabase.from('app_settings').upsert({ key, value, updated_at: new Date().toISOString(), updated_by: user?.id });
    if (error) return toast(error.message, 'error');
    toast(msg, 'success'); reloadSettings();
  };

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Admin" title="Settings" subtitle="Pricing & credits, generation limits, D³ watermark and AI provider configuration." />

      <BillingSettings />

      <section className="card p-6">
        <h2 className="text-xl">Generation limits</h2>
        <p className="mt-1 text-sm text-muted">Enforced server-side in the edge function. Failed generations don’t count.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Num label="Per user / day" value={lim.daily_per_user} onChange={(n) => setLim({ ...lim, daily_per_user: n })} />
          <Num label="Per user / month" value={lim.monthly_per_user} onChange={(n) => setLim({ ...lim, monthly_per_user: n })} />
          <Num label="Whole app / day" value={lim.global_daily} onChange={(n) => setLim({ ...lim, global_daily: n })} />
        </div>
        <Button className="mt-4" icon={<Save className="size-4" />} onClick={() => saveKey('generation_limits', lim, 'Limits saved')}>Save limits</Button>
      </section>

      <section className="card grid gap-6 p-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <h2 className="text-xl">D³ watermark</h2>
          <p className="text-sm text-muted">Applied bottom-right to every exported (downloaded) generated image. Originals are never watermarked.</p>
          <Toggle checked={wm.enabled} onChange={(v) => setWm({ ...wm, enabled: v })} label="Watermark exports" />
          <label className="block"><span className="label">Text</span><input className="input" value={wm.text} maxLength={60} onChange={(e) => setWm({ ...wm, text: e.target.value })} /></label>
          <Range label={`Opacity · ${Math.round(wm.opacity * 100)}%`} min={0.15} max={1} step={0.05} value={wm.opacity} onChange={(v) => setWm({ ...wm, opacity: v })} />
          <Range label={`Size · ${(wm.scale * 100).toFixed(1)}% of width`} min={0.015} max={0.05} step={0.001} value={wm.scale} onChange={(v) => setWm({ ...wm, scale: v })} />
          <Range label={`Margin · ${(wm.margin * 100).toFixed(1)}%`} min={0.01} max={0.06} step={0.0025} value={wm.margin} onChange={(v) => setWm({ ...wm, margin: v })} />
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm font-semibold">Colour <input type="color" value={wm.color} onChange={(e) => setWm({ ...wm, color: e.target.value })} className="h-9 w-12 rounded-lg border border-line bg-transparent" /></label>
            <Toggle checked={wm.shadow} onChange={(v) => setWm({ ...wm, shadow: v })} label="Soft shadow" />
          </div>
          <div className="flex gap-2">
            <Button icon={<Save className="size-4" />} onClick={() => saveKey('watermark', wm, 'Watermark saved')}>Save watermark</Button>
            <Button variant="ghost" onClick={() => setWm(DEFAULT_WATERMARK)}>Reset to default</Button>
          </div>
        </div>
        <div><p className="label">Live preview</p><canvas ref={canvas} className="w-full rounded-2xl ring-1 ring-line" aria-label="Watermark preview" /></div>
      </section>

      <section className="card p-6">
        <h2 className="text-xl">AI provider</h2>
        {providerErr ? <p className="mt-3 flex gap-2 text-sm text-rose"><AlertTriangle className="size-4" />{providerErr}</p> : provider && (
          <p className="mt-3 flex items-center gap-2 text-sm font-semibold">{provider.configured ? <CheckCircle2 className="size-4 text-emerald-500" /> : <AlertTriangle className="size-4 text-rose" />}{provider.providerLabel} · <code>{provider.model}</code> · {provider.configured ? 'ready' : `missing ${provider.missing.join(', ')}`}</p>
        )}
        <p className="mt-4 text-sm text-muted">API keys are secrets and can only be set server-side — never in this dashboard or the frontend. From the project folder:</p>
        <pre className="mt-3 overflow-x-auto rounded-2xl bg-[#0d0b0a] p-4 text-xs leading-relaxed text-[#f3d9b1]">{`# Google Gemini (default)
supabase secrets set AI_PROVIDER=gemini GEMINI_API_KEY=your-key
# optional: GEMINI_MODEL=gemini-2.5-flash-image

# …or Replicate (FLUX Kontext)
supabase secrets set AI_PROVIDER=replicate REPLICATE_API_TOKEN=r8_...
# optional: REPLICATE_MODEL=black-forest-labs/flux-kontext-pro`}</pre>
        <p className="mt-3 text-xs text-muted">Or: Supabase Dashboard → Edge Functions → Secrets. Changes apply immediately — no redeploy needed.</p>
      </section>
    </div>
  );
}

function Num({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return <label className="block"><span className="label">{label}</span><input type="number" min={0} className="input" value={value} onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))} /></label>;
}
function Range({ label, ...p }: { label: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void }) {
  return <label className="block"><span className="label">{label}</span><input type="range" min={p.min} max={p.max} step={p.step} value={p.value} onChange={(e) => p.onChange(Number(e.target.value))} className="w-full accent-[var(--accent)]" /></label>;
}
