import { useCallback, useEffect, useState } from 'react';
import { Search, Shield, ShieldOff } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Button, PageHeader, Spinner } from '@/components/ui';
import { timeAgo } from '@/lib/cn';

interface Row { id: string; email: string; display_name: string | null; catalog_preference: string | null; onboarded: boolean | null; is_admin: boolean; generations: number; created_at: string; last_sign_in_at: string | null }
const PAGE = 50;

export default function AdminUsers() {
  const { user } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);

  const load = useCallback(async () => {
    setRows(null);
    const { data, error } = await supabase.rpc('admin_list_users', { search: q || null, page_size: PAGE, page_offset: page * PAGE });
    if (error) { toast(error.message, 'error'); setRows([]); } else setRows(data as Row[]);
  }, [q, page, toast]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const setRole = async (r: Row) => {
    if (!confirm(r.is_admin ? `Remove admin rights from ${r.email}?` : `Make ${r.email} an administrator?`)) return;
    const { error } = await supabase.rpc('admin_set_role', { target: r.id, make_admin: !r.is_admin });
    if (error) return toast(error.message, 'error');
    toast('Role updated', 'success');
    load();
  };

  return (
    <div>
      <PageHeader eyebrow="Admin" title="Registered users" subtitle="Emails are visible to administrators only." />
      <label className="relative mb-4 block max-w-md"><Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" /><input className="input pl-10" placeholder="Search email or name" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} /></label>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wider text-muted"><tr><th className="p-4">User</th><th className="p-4">Catalogue</th><th className="p-4">Generations</th><th className="p-4">Joined</th><th className="p-4">Last sign-in</th><th className="p-4 text-right">Role</th></tr></thead>
          <tbody>
            {rows === null ? <tr><td colSpan={6} className="p-8 text-center"><Spinner /></td></tr> : rows.length === 0 ? <tr><td colSpan={6} className="p-8 text-center text-muted">No users found.</td></tr> : rows.map((r) => (
              <tr key={r.id} className="border-b border-line last:border-0">
                <td className="p-4"><p className="font-semibold">{r.display_name ?? '—'}</p><p className="text-xs text-muted">{r.email}</p></td>
                <td className="p-4 capitalize">{r.catalog_preference ?? '—'}{!r.onboarded && <span className="ml-2 chip">not onboarded</span>}</td>
                <td className="p-4">{r.generations}</td>
                <td className="p-4 text-muted">{new Date(r.created_at).toLocaleDateString()}</td>
                <td className="p-4 text-muted">{r.last_sign_in_at ? timeAgo(r.last_sign_in_at) : '—'}</td>
                <td className="p-4 text-right">
                  {r.id === user?.id ? <span className="chip">You · admin</span> : (
                    <Button size="sm" variant={r.is_admin ? 'secondary' : 'ghost'} icon={r.is_admin ? <ShieldOff className="size-4" /> : <Shield className="size-4" />} onClick={() => setRole(r)}>{r.is_admin ? 'Revoke admin' : 'Make admin'}</Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
        <Button size="sm" variant="secondary" disabled={(rows?.length ?? 0) < PAGE} onClick={() => setPage(page + 1)}>Next</Button>
      </div>
    </div>
  );
}
