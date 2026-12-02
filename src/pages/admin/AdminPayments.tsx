import { useEffect, useState } from 'react';
import { Banknote, Coins, CreditCard, Users } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { PageHeader, Segmented, Spinner } from '@/components/ui';
import { cn, timeAgo } from '@/lib/cn';

interface Pay { reference: string; user_id: string; pack_id: string; credits: number; amount_kobo: number; status: string; channel: string | null; created_at: string; paid_at: string | null }
interface Stats { revenue_kobo_total: number; revenue_kobo_30d: number; payments_success: number; payments_pending: number; credits_sold: number; credits_used: number; credits_refunded: number; credits_outstanding: number; paying_users: number }
const naira = (kobo: number) => '₦' + (kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 0 });

export default function AdminPayments() {
  const [rows, setRows] = useState<Pay[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [filter, setFilter] = useState<'success' | 'all'>('success');

  useEffect(() => { supabase.rpc('admin_billing_stats').then(({ data }) => setStats(data)); }, []);
  useEffect(() => {
    setRows(null);
    let q = supabase.from('payments').select('*').order('created_at', { ascending: false }).limit(200);
    if (filter === 'success') q = q.eq('status', 'success');
    q.then(({ data }) => setRows((data as Pay[]) ?? []));
  }, [filter]);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Admin" title="Payments & credits" subtitle="Paystack sales. Payouts go from Paystack to your bank account (see Paystack → Settlements)."
        actions={<Segmented value={filter} onChange={setFilter} options={[{ value: 'success', label: 'Successful' }, { value: 'all', label: 'All' }]} />} />
      {stats && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi icon={<Banknote />} label="Revenue (all time)" value={naira(stats.revenue_kobo_total)} sub={`${naira(stats.revenue_kobo_30d)} last 30 days`} />
          <Kpi icon={<CreditCard />} label="Payments" value={stats.payments_success} sub={`${stats.payments_pending} pending`} />
          <Kpi icon={<Users />} label="Paying users" value={stats.paying_users} />
          <Kpi icon={<Coins />} label="Credits" value={`${stats.credits_sold} sold`} sub={`${stats.credits_used} used · ${stats.credits_outstanding} unspent`} />
        </div>
      )}
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wider text-muted"><tr><th className="p-4">Reference</th><th className="p-4">Pack</th><th className="p-4">Amount</th><th className="p-4">Status</th><th className="p-4">Channel</th><th className="p-4">When</th></tr></thead>
          <tbody>
            {rows === null ? <tr><td colSpan={6} className="p-8 text-center"><Spinner /></td></tr> : rows.length === 0 ? <tr><td colSpan={6} className="p-8 text-center text-muted">No payments yet.</td></tr> : rows.map((p) => (
              <tr key={p.reference} className="border-b border-line last:border-0">
                <td className="p-4 font-mono text-xs">{p.reference}</td>
                <td className="p-4 capitalize">{p.pack_id} · {p.credits} credits</td>
                <td className="p-4 font-semibold">{naira(p.amount_kobo)}</td>
                <td className="p-4"><span className={cn('chip capitalize', p.status === 'success' && 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400')}>{p.status}</span></td>
                <td className="p-4 capitalize text-muted">{p.channel ?? '—'}</td>
                <td className="p-4 text-muted">{timeAgo(p.paid_at ?? p.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Kpi({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="card p-5">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted [&_svg]:size-4 [&_svg]:text-accent">{icon}{label}</div>
      <p className="mt-3 font-display text-3xl">{value}</p>
      {sub && <p className="mt-1 text-xs text-muted">{sub}</p>}
    </div>
  );
}
