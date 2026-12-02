import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, AlertTriangle, Banknote, CheckCircle2, Clock, Flag, Heart, ScanFace, Scissors, Users, Wand2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { getProviderStatus, type ProviderStatus } from '@/lib/api';
import { PageHeader, Spinner } from '@/components/ui';

interface Stats {
  users_total: number; users_7d: number; onboarded: number; scans_total: number; favourites_total: number; hairstyles_active: number;
  generations_total: number; generations_today: number; generations_succeeded: number; generations_failed: number; avg_duration_ms: number; open_reports: number;
  by_provider: Record<string, number>; by_day: { day: string; succeeded: number; failed: number }[];
  top_styles: { name: string; count: number }[]; top_favourites: { name: string; count: number }[]; face_shapes: Record<string, number>;
}

export default function AdminOverview() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [provider, setProvider] = useState<ProviderStatus | null>(null);
  const [providerErr, setProviderErr] = useState<string | null>(null);
  const [billing, setBilling] = useState<{ revenue_kobo_total: number; revenue_kobo_30d: number; payments_success: number; credits_used: number } | null>(null);

  useEffect(() => {
    supabase.rpc('admin_stats').then(({ data, error }) => (error ? setErr(error.message) : setStats(data)));
    getProviderStatus().then(setProvider).catch((e) => setProviderErr(e.message));
    supabase.rpc('admin_billing_stats').then(({ data }) => data && setBilling(data));
  }, []);

  if (err) return <p className="text-rose">{err}</p>;
  if (!stats) return <div className="grid min-h-[40vh] place-items-center"><Spinner className="size-7" /></div>;
  const successRate = stats.generations_total ? Math.round((stats.generations_succeeded / stats.generations_total) * 100) : 0;
  const maxDay = Math.max(1, ...stats.by_day.map((d) => d.succeeded + d.failed));

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Admin" title="Overview" subtitle="Usage, AI API health and catalogue activity." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={<Users />} label="Registered users" value={stats.users_total} sub={`+${stats.users_7d} this week · ${stats.onboarded} onboarded`} />
        <Kpi icon={<Wand2 />} label="Generations" value={stats.generations_total} sub={`${stats.generations_today} today`} />
        <Kpi icon={<CheckCircle2 />} label="Success rate" value={`${successRate}%`} sub={`${stats.generations_failed} failed`} />
        <Kpi icon={<Clock />} label="Avg. generation time" value={`${(stats.avg_duration_ms / 1000).toFixed(1)}s`} sub="successful only" />
        <Kpi icon={<ScanFace />} label="Face scans" value={stats.scans_total} />
        <Kpi icon={<Heart />} label="Favourites" value={stats.favourites_total} />
        <Kpi icon={<Scissors />} label="Active hairstyles" value={stats.hairstyles_active} />
        {billing && <Link to="/admin/payments" className="col-span-2 lg:col-span-4"><Kpi icon={<Banknote />} label="Revenue" value={'₦' + (billing.revenue_kobo_total / 100).toLocaleString('en-NG')} sub={`₦${(billing.revenue_kobo_30d / 100).toLocaleString('en-NG')} last 30 days · ${billing.payments_success} payments · ${billing.credits_used} credits used`} /></Link>}
        <Link to="/admin/reports"><Kpi icon={<Flag />} label="Open reports" value={stats.open_reports} alert={stats.open_reports > 0} /></Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card p-6 lg:col-span-2">
          <h2 className="flex items-center gap-2 text-xl"><Activity className="size-5 text-accent" />AI API usage — last 14 days</h2>
          <div className="mt-6 flex h-48 items-end gap-1.5" role="img" aria-label="Daily generations chart">
            {stats.by_day.map((d) => (
              <div key={d.day} className="group relative flex h-full flex-1 flex-col justify-end" title={`${d.day}: ${d.succeeded} succeeded, ${d.failed} failed`}>
                <div className="rounded-t-md bg-rose/70" style={{ height: `${(d.failed / maxDay) * 100}%` }} />
                <div className="gold-bg rounded-t-md" style={{ height: `${(d.succeeded / maxDay) * 100}%`, minHeight: d.succeeded ? 3 : 0 }} />
                <span className="mt-1.5 text-center text-[9px] text-muted">{new Date(d.day).getDate()}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-4 text-xs text-muted"><span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm gold-bg" />Succeeded</span><span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-rose/70" />Failed</span></div>
        </section>
        <section className="card p-6">
          <h2 className="text-xl">AI provider</h2>
          {providerErr ? <p className="mt-3 flex gap-2 text-sm text-rose"><AlertTriangle className="size-4 shrink-0" />{providerErr}</p> : !provider ? <Spinner className="mt-4" /> : (
            <div className="mt-4 space-y-2 text-sm">
              <p className="flex items-center gap-2 font-semibold">{provider.configured ? <CheckCircle2 className="size-4 text-emerald-500" /> : <AlertTriangle className="size-4 text-rose" />}{provider.providerLabel} — {provider.configured ? 'configured' : 'not configured'}</p>
              <p className="text-muted">Model: <code>{provider.model}</code></p>
              {!provider.configured && <p className="text-muted">Missing secret: <code>{provider.missing.join(', ')}</code></p>}
              <p className="text-muted">Limits: {provider.usage.limits.daily_per_user}/user/day · {provider.usage.limits.global_daily} global/day</p>
            </div>
          )}
          <h3 className="mt-6 text-sm font-semibold">Generations by provider</h3>
          <ul className="mt-2 space-y-1 text-sm text-muted">{Object.entries(stats.by_provider).map(([k, v]) => <li key={k} className="flex justify-between"><span>{k}</span><b className="text-text">{v}</b></li>)}{!Object.keys(stats.by_provider).length && <li>None yet</li>}</ul>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <RankList title="Most generated styles" rows={stats.top_styles} />
        <RankList title="Most favourited styles" rows={stats.top_favourites} />
        <RankList title="Face shapes scanned" rows={Object.entries(stats.face_shapes).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count)} />
      </div>
    </div>
  );
}

function Kpi({ icon, label, value, sub, alert }: { icon: React.ReactNode; label: string; value: React.ReactNode; sub?: string; alert?: boolean }) {
  return (
    <div className={`card h-full p-5 ${alert ? 'border-rose/50' : ''}`}>
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted [&_svg]:size-4 [&_svg]:text-accent">{icon}{label}</div>
      <p className="mt-3 font-display text-3xl">{value}</p>
      {sub && <p className="mt-1 text-xs text-muted">{sub}</p>}
    </div>
  );
}

function RankList({ title, rows }: { title: string; rows: { name: string; count: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <section className="card p-6">
      <h2 className="text-lg">{title}</h2>
      {rows.length === 0 ? <p className="mt-3 text-sm text-muted">No data yet.</p> : (
        <ul className="mt-4 space-y-2.5">
          {rows.map((r) => (
            <li key={r.name} className="text-sm">
              <div className="flex justify-between"><span className="capitalize">{r.name}</span><b>{r.count}</b></div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2"><div className="h-full gold-bg" style={{ width: `${(r.count / max) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
