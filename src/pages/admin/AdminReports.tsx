import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flag, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/context/ToastContext';
import { Button, EmptyState, PageHeader, Segmented, Spinner } from '@/components/ui';
import { timeAgo } from '@/lib/cn';

interface Report { id: string; reporter_id: string | null; generation_id: string | null; hairstyle_id: string | null; reason: string; details: string | null; status: string; admin_note: string | null; created_at: string; hairstyles?: { name: string; slug: string } | null; generations?: { provider: string; model: string | null; kind: string } | null }
const LABEL: Record<string, string> = { identity_changed: 'Identity changed', poor_quality: 'Poor quality', inappropriate: 'Inappropriate', wrong_style: 'Wrong style', catalogue_error: 'Catalogue error', other: 'Other' };

export default function AdminReports() {
  const toast = useToast();
  const [rows, setRows] = useState<Report[] | null>(null);
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    let q = supabase.from('reports').select('*, hairstyles(name, slug), generations(provider, model, kind)').order('created_at', { ascending: false }).limit(200);
    if (filter === 'open') q = q.in('status', ['open', 'reviewing']);
    const { data, error } = await q;
    if (error) toast(error.message, 'error');
    setRows((data as Report[]) ?? []);
  }, [filter, toast]);
  useEffect(() => { load(); }, [load]);

  const update = async (r: Report, status: string) => {
    const { error } = await supabase.from('reports').update({ status, admin_note: notes[r.id] ?? r.admin_note, resolved_at: ['resolved', 'dismissed'].includes(status) ? new Date().toISOString() : null }).eq('id', r.id);
    if (error) return toast(error.message, 'error');
    toast(`Marked ${status}`, 'success'); load();
  };
  const del = async (r: Report) => {
    if (!confirm('Delete this report?')) return;
    const { error } = await supabase.from('reports').delete().eq('id', r.id);
    if (error) return toast(error.message, 'error');
    load();
  };

  return (
    <div>
      <PageHeader eyebrow="Admin" title="Reports" subtitle="User reports about results and catalogue entries. User photos stay private — reports show metadata only."
        actions={<Segmented value={filter} onChange={setFilter} options={[{ value: 'open', label: 'Open' }, { value: 'all', label: 'All' }]} />} />
      {rows === null ? <Spinner /> : rows.length === 0 ? <EmptyState icon={<Flag className="size-6" />} title="No reports" body="Nothing needs your attention." /> : (
        <div className="space-y-3">
          {rows.map((r) => (
            <div key={r.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{LABEL[r.reason] ?? r.reason} <span className="chip ml-2 capitalize">{r.status}</span></p>
                  <p className="mt-1 text-xs text-muted">{timeAgo(r.created_at)}
                    {r.hairstyles && <> · Style: <Link to={`/app/styles/${r.hairstyles.slug}`} className="underline">{r.hairstyles.name}</Link></>}
                    {r.generations && <> · Generation ({r.generations.kind}, {r.generations.provider}{r.generations.model ? ` / ${r.generations.model}` : ''})</>}
                  </p>
                </div>
                <button onClick={() => del(r)} aria-label="Delete report" className="text-muted hover:text-rose"><Trash2 className="size-4" /></button>
              </div>
              {r.details && <p className="mt-3 rounded-2xl bg-surface-2 p-3 text-sm">{r.details}</p>}
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input className="input flex-1" placeholder="Internal note" defaultValue={r.admin_note ?? ''} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} />
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => update(r, 'reviewing')}>Reviewing</Button>
                  <Button size="sm" onClick={() => update(r, 'resolved')}>Resolve</Button>
                  <Button size="sm" variant="ghost" onClick={() => update(r, 'dismissed')}>Dismiss</Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
