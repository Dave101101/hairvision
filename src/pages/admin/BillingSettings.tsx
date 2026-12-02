import { useEffect, useState } from 'react';
import { Plus, Save, Trash2, Wand2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Button, Toggle } from '@/components/ui';
import { cn } from '@/lib/cn';

interface Billing { enabled: boolean; currency: string; signup_credits: number; cost_per_image_usd: number; usd_to_ngn: number; markup_percent: number }
interface Pack { id: string; name: string; credits: number; price_ngn: number; badge?: string }

const DEFAULT_BILLING: Billing = { enabled: true, currency: 'NGN', signup_credits: 2, cost_per_image_usd: 0.039, usd_to_ngn: 1550, markup_percent: 25 };
const naira = (n: number) => '₦' + Math.round(n).toLocaleString('en-NG');

/** Paystack Nigeria local fee: 1.5% + ₦100 (₦100 waived under ₦2,500), capped at ₦2,000. */
export const paystackFee = (price: number) => Math.min(2000, price * 0.015 + (price >= 2500 ? 100 : 0));

function suggestPrice(credits: number, b: Billing) {
  const target = credits * b.cost_per_image_usd * b.usd_to_ngn * (1 + b.markup_percent / 100);
  let price = Math.ceil(target / 0.985 / 50) * 50;
  while (price - paystackFee(price) < target) price += 50;
  return price;
}

export function BillingSettings() {
  const { user } = useAuth();
  const toast = useToast();
  const [b, setB] = useState<Billing>(DEFAULT_BILLING);
  const [packs, setPacks] = useState<Pack[]>([]);

  useEffect(() => {
    supabase.from('app_settings').select('key, value').in('key', ['billing', 'credit_packs']).then(({ data }) => {
      for (const r of data ?? []) {
        if (r.key === 'billing') setB({ ...DEFAULT_BILLING, ...(r.value as object) });
        if (r.key === 'credit_packs') setPacks(r.value as Pack[]);
      }
    });
  }, []);

  const save = async () => {
    const clean = packs.filter((p) => p.credits > 0 && p.price_ngn >= 50).map((p) => ({ ...p, id: p.id || p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || `pack-${p.credits}` }));
    const { error } = await supabase.from('app_settings').upsert([
      { key: 'billing', value: b, updated_by: user?.id, updated_at: new Date().toISOString() },
      { key: 'credit_packs', value: clean, updated_by: user?.id, updated_at: new Date().toISOString() },
    ]);
    toast(error?.message ?? 'Pricing saved', error ? 'error' : 'success');
  };

  const setPack = (i: number, p: Partial<Pack>) => setPacks((xs) => xs.map((x, j) => (j === i ? { ...x, ...p } : x)));

  return (
    <section className="card space-y-5 p-6">
      <div>
        <h2 className="text-xl">Credits & pricing (Paystack)</h2>
        <p className="mt-1 text-sm text-muted">Users buy credit packs; each AI generation uses 1 credit. Failed generations are refunded automatically. Admin accounts generate free.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Toggle checked={b.enabled} onChange={(v) => setB({ ...b, enabled: v })} label="Charge credits for generations" description="Off = free generations (only daily limits apply)." />
        <label className="block"><span className="label">Free credits for new users</span><input type="number" min={0} className="input" value={b.signup_credits} onChange={(e) => setB({ ...b, signup_credits: Math.max(0, Number(e.target.value) || 0) })} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block"><span className="label">AI cost per image (USD)</span><input type="number" step="0.001" min={0} className="input" value={b.cost_per_image_usd} onChange={(e) => setB({ ...b, cost_per_image_usd: Number(e.target.value) || 0 })} /></label>
        <label className="block"><span className="label">₦ per $1</span><input type="number" min={1} className="input" value={b.usd_to_ngn} onChange={(e) => setB({ ...b, usd_to_ngn: Number(e.target.value) || 0 })} /></label>
        <label className="block"><span className="label">Your markup %</span><input type="number" min={0} className="input" value={b.markup_percent} onChange={(e) => setB({ ...b, markup_percent: Number(e.target.value) || 0 })} /></label>
      </div>

      <div className="space-y-3">
        <p className="label">Credit packs</p>
        {packs.map((p, i) => {
          const cost = p.credits * b.cost_per_image_usd * b.usd_to_ngn;
          const fee = paystackFee(p.price_ngn);
          const profit = p.price_ngn - fee - cost;
          const margin = cost > 0 ? (profit / cost) * 100 : 0;
          return (
            <div key={i} className="rounded-2xl border border-line p-3">
              <div className="grid gap-2 sm:grid-cols-[1fr_90px_120px_1fr_auto] sm:items-end">
                <label><span className="label">Name</span><input className="input" value={p.name} onChange={(e) => setPack(i, { name: e.target.value })} /></label>
                <label><span className="label">Credits</span><input type="number" min={1} className="input" value={p.credits} onChange={(e) => setPack(i, { credits: Math.max(1, Number(e.target.value) || 1) })} /></label>
                <label><span className="label">Price ₦</span><input type="number" min={50} className="input" value={p.price_ngn} onChange={(e) => setPack(i, { price_ngn: Number(e.target.value) || 0 })} /></label>
                <label><span className="label">Badge (optional)</span><input className="input" value={p.badge ?? ''} onChange={(e) => setPack(i, { badge: e.target.value || undefined })} placeholder="Most popular" /></label>
                <div className="flex gap-1">
                  <button onClick={() => setPack(i, { price_ngn: suggestPrice(p.credits, b) })} title="Set price from cost + markup + Paystack fee" className="grid size-11 place-items-center rounded-xl border border-line text-accent hover:bg-surface-2"><Wand2 className="size-4" /></button>
                  <button onClick={() => setPacks((xs) => xs.filter((_, j) => j !== i))} aria-label="Remove pack" className="grid size-11 place-items-center rounded-xl border border-line text-rose hover:bg-surface-2"><Trash2 className="size-4" /></button>
                </div>
              </div>
              <p className={cn('mt-2 text-xs', profit < 0 ? 'text-rose' : 'text-muted')}>
                AI cost ≈ {naira(cost)} · Paystack fee ≈ {naira(fee)} · <b className={profit < 0 ? 'text-rose' : 'text-text'}>Your profit ≈ {naira(profit)} ({margin.toFixed(0)}%)</b> · {naira(p.price_ngn / p.credits)}/look
              </p>
            </div>
          );
        })}
        <Button variant="secondary" size="sm" icon={<Plus className="size-4" />} onClick={() => setPacks((xs) => [...xs, { id: '', name: 'New pack', credits: 20, price_ngn: suggestPrice(20, b) }])}>Add pack</Button>
      </div>

      <Button icon={<Save className="size-4" />} onClick={save}>Save pricing</Button>

      <div className="rounded-2xl bg-surface-2 p-4 text-sm text-muted">
        <p className="font-semibold text-text">Connect Paystack (one time)</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>Create/verify your business at <a className="underline" href="https://dashboard.paystack.com" target="_blank" rel="noreferrer">dashboard.paystack.com</a> and add your bank account for settlements.</li>
          <li>Copy your <b>Secret key</b> (Settings → API Keys). Use the <code>sk_test_…</code> key first to test.</li>
          <li>Add it in Supabase → Edge Functions → Secrets as <code>PAYSTACK_SECRET_KEY</code>.</li>
          <li>Set the Paystack <b>Webhook URL</b> to <code>{(import.meta.env.VITE_SUPABASE_URL || import.meta.env.NEXT_PUBLIC_SUPABASE_URL || 'https://YOUR-REF.supabase.co')}/functions/v1/paystack-webhook</code></li>
          <li>Deploy the functions: <code>payments</code>, <code>paystack-webhook</code>, <code>hair-transform</code>.</li>
        </ol>
      </div>
    </section>
  );
}
