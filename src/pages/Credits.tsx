import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CheckCircle2, Coins, CreditCard, Loader2, ShieldCheck, Sparkles, XCircle } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { supabase } from '@/lib/supabase';
import { ApiError, getPacks, startPayment, verifyPayment, type PacksResponse } from '@/lib/api';
import { Button, ButtonLink, PageHeader, Spinner } from '@/components/ui';
import { ConfigNotice } from '@/components/ConfigNotice';
import { cn, timeAgo } from '@/lib/cn';

const naira = (n: number) => '₦' + n.toLocaleString('en-NG', { maximumFractionDigits: 0 });
const REASON: Record<string, string> = { signup_bonus: 'Welcome credits', purchase: 'Credit purchase', generation: 'AI transformation', refund: 'Refund (failed generation)', admin_adjust: 'Adjustment' };

interface Tx { id: string; delta: number; reason: string; note: string | null; created_at: string }

export default function Credits() {
  const { credits, setCredits, refreshCredits } = useAppData();
  const { user, isAdmin } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [info, setInfo] = useState<PacksResponse | null>(null);
  const [infoErr, setInfoErr] = useState<string | null>(null);
  const [buying, setBuying] = useState<string | null>(null);
  const [verify, setVerify] = useState<{ state: 'checking' | 'success' | 'pending' | 'failed'; message?: string; credits?: number } | null>(null);
  const [txs, setTxs] = useState<Tx[] | null>(null);

  const loadTxs = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase.from('credit_transactions').select('id, delta, reason, note, created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(50);
    setTxs((data as Tx[]) ?? []);
  }, [user]);

  useEffect(() => {
    getPacks().then((r) => { setInfo(r); setCredits(r.balance); }).catch((e) => setInfoErr((e as Error).message));
    loadTxs();
  }, [loadTxs, setCredits]);

  // Returning from Paystack: ?reference=… (also ?trxref=…)
  useEffect(() => {
    const ref = params.get('reference') ?? params.get('trxref');
    if (!ref) return;
    let cancelled = false;
    setVerify({ state: 'checking' });
    (async () => {
      for (let attempt = 0; attempt < 6 && !cancelled; attempt++) {
        try {
          const r = await verifyPayment(ref);
          if (r.ok) {
            setVerify({ state: 'success', credits: r.credits });
            setCredits(r.balance);
            toast(`${r.credits} credits added 🎉`, 'success');
            loadTxs();
            break;
          }
          if (r.status === 'failed' || r.status === 'abandoned') { setVerify({ state: 'failed', message: r.message ?? 'Payment was not completed.' }); break; }
          setVerify({ state: 'pending', message: 'Waiting for Paystack to confirm your payment…' });
        } catch (e) {
          setVerify({ state: 'failed', message: (e as Error).message });
          break;
        }
        await new Promise((res) => setTimeout(res, 3000));
      }
      const p = new URLSearchParams(params); p.delete('reference'); p.delete('trxref'); setParams(p, { replace: true });
      refreshCredits();
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const buy = async (packId: string) => {
    setBuying(packId);
    try {
      const { authorizationUrl } = await startPayment(packId);
      window.location.href = authorizationUrl; // Paystack secure checkout
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not start payment.', 'error');
      setBuying(null);
    }
  };

  return (
    <div>
      <PageHeader eyebrow="Credits" title="Create more looks" subtitle="Each AI transformation uses 1 credit. If a generation fails, your credit is returned automatically." />

      {verify && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={cn('card mb-6 flex items-center gap-3 p-4', verify.state === 'success' && 'border-emerald-500/50', verify.state === 'failed' && 'border-rose/50')}>
          {verify.state === 'success' ? <CheckCircle2 className="size-6 text-emerald-500" /> : verify.state === 'failed' ? <XCircle className="size-6 text-rose" /> : <Loader2 className="size-6 animate-spin text-accent" />}
          <div className="text-sm">
            <p className="font-semibold">{verify.state === 'success' ? `Payment successful — ${verify.credits} credits added` : verify.state === 'failed' ? 'Payment not completed' : 'Confirming your payment…'}</p>
            {verify.message && <p className="text-muted">{verify.message}</p>}
          </div>
          {verify.state === 'success' && <ButtonLink to="/app/studio" size="sm" variant="gold" className="ml-auto">Use them</ButtonLink>}
        </motion.div>
      )}

      <div className="relative mb-8 overflow-hidden rounded-[2rem] bg-[#0d0b0a] p-6 text-[#f6efe7] sm:p-8">
        <div className="absolute inset-0 bg-[radial-gradient(70%_120%_at_100%_0%,rgba(226,178,115,.3),transparent)]" />
        <div className="relative flex items-center gap-4">
          <div className="grid size-14 place-items-center rounded-2xl gold-bg text-[#1a120b]"><Coins className="size-7" /></div>
          <div>
            <p className="text-sm text-white/60">Your balance</p>
            <p className="font-display text-4xl">{credits ?? '—'} <span className="text-lg text-white/60">credit{credits === 1 ? '' : 's'}</span></p>
            {isAdmin && <p className="text-xs text-[#e2b273]">Admin accounts generate for free (for testing).</p>}
          </div>
        </div>
      </div>

      {infoErr && <div className="mb-6"><ConfigNotice title="Payments unavailable"><p>{infoErr}</p></ConfigNotice></div>}
      {info && !info.configured && (
        <div className="mb-6"><ConfigNotice title="Payments aren’t switched on yet"><p>The administrator needs to add the Paystack secret key. Credit packs will become available shortly.</p></ConfigNotice></div>
      )}
      {info && !info.enabled && <div className="mb-6"><ConfigNotice title="Purchases are paused"><p>Credit purchases are currently disabled.</p></ConfigNotice></div>}

      {!info && !infoErr ? <Spinner /> : info && (
        <div className="grid gap-4 md:grid-cols-3">
          {info.packs.map((p) => (
            <div key={p.id} className={cn('card relative flex flex-col p-6', p.badge && 'border-accent ring-4 ring-[var(--glow)]')}>
              {p.badge && <span className="absolute -top-3 left-6 rounded-full gold-bg px-3 py-1 text-xs font-bold text-[#1a120b]">{p.badge}</span>}
              <p className="font-display text-2xl">{p.name}</p>
              <p className="mt-3 flex items-baseline gap-1"><span className="font-display text-5xl">{p.credits}</span><span className="text-muted">looks</span></p>
              <p className="mt-1 text-sm text-muted">{naira(p.price_ngn / p.credits)} per look</p>
              <div className="flex-1" />
              <Button variant={p.badge ? 'gold' : 'primary'} size="lg" className="mt-6 w-full" loading={buying === p.id} disabled={!info.configured || !info.enabled || !!buying} onClick={() => buy(p.id)} icon={<CreditCard className="size-4" />}>
                Pay {naira(p.price_ngn)}
              </Button>
            </div>
          ))}
        </div>
      )}
      <p className="mt-4 flex items-center gap-2 text-xs text-muted"><ShieldCheck className="size-4 text-accent" />Secure checkout by Paystack — card, bank transfer or USSD. We never see your card details.</p>

      <section className="mt-10">
        <h2 className="mb-3 flex items-center gap-2 text-xl"><Sparkles className="size-5 text-accent" />Credit history</h2>
        {txs === null ? <Spinner /> : txs.length === 0 ? <p className="text-sm text-muted">No activity yet.</p> : (
          <div className="card divide-y divide-line">
            {txs.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-3 p-4 text-sm">
                <div><p className="font-semibold">{REASON[t.reason] ?? t.reason}</p><p className="text-xs text-muted">{t.note ? `${t.note} · ` : ''}{timeAgo(t.created_at)}</p></div>
                <span className={cn('font-display text-lg', t.delta > 0 ? 'text-emerald-500' : 'text-muted')}>{t.delta > 0 ? '+' : ''}{t.delta}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
