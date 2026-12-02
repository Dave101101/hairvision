import { useCallback, useEffect, useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAppData } from '@/context/AppDataContext';
import { useToast } from '@/context/ToastContext';
import { Button, PageHeader, Spinner } from '@/components/ui';
import type { Category } from '@/lib/types';

const slugify = (s: string) => s.toLowerCase().replace(/[^\w\s-]/g, '').replace(/[\s_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');

export default function AdminCategories() {
  const toast = useToast();
  const { reloadCatalog } = useAppData();
  const [rows, setRows] = useState<(Category & { count?: number })[] | null>(null);
  const [draft, setDraft] = useState({ name: '', catalog: 'women', description: '' });

  const load = useCallback(async () => {
    const { data } = await supabase.from('hairstyle_categories').select('*, hairstyles(count)').order('sort_order');
    setRows((data ?? []).map((c: any) => ({ ...c, count: c.hairstyles?.[0]?.count ?? 0 })));
  }, []);
  useEffect(() => { load(); }, [load]);

  const save = async (c: Category) => {
    const { error } = await supabase.from('hairstyle_categories').update({ name: c.name, catalog: c.catalog, description: c.description, sort_order: c.sort_order }).eq('id', c.id);
    if (error) return toast(error.message, 'error');
    toast('Category saved', 'success'); reloadCatalog();
  };
  const add = async () => {
    if (!draft.name.trim()) return;
    const { error } = await supabase.from('hairstyle_categories').insert({ ...draft, slug: slugify(draft.name), sort_order: (rows?.length ?? 0) + 1 });
    if (error) return toast(error.message, 'error');
    setDraft({ name: '', catalog: 'women', description: '' }); toast('Category added', 'success'); load(); reloadCatalog();
  };
  const del = async (c: Category & { count?: number }) => {
    if (c.count) return toast('Move or delete this category’s hairstyles first.', 'error');
    if (!confirm(`Delete “${c.name}”?`)) return;
    const { error } = await supabase.from('hairstyle_categories').delete().eq('id', c.id);
    if (error) return toast(error.message, 'error');
    toast('Category deleted', 'success'); load(); reloadCatalog();
  };
  const edit = (id: string, p: Partial<Category>) => setRows((r) => r!.map((x) => (x.id === id ? { ...x, ...p } : x)));

  return (
    <div>
      <PageHeader eyebrow="Admin" title="Categories" subtitle="Collections that organise the men’s, women’s and unisex catalogues." />
      <div className="card mb-6 grid gap-3 p-4 sm:grid-cols-[1fr_160px_2fr_auto] sm:items-end">
        <label><span className="label">Name</span><input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="e.g. Ghanaian Classics" /></label>
        <label><span className="label">Catalogue</span><select className="input" value={draft.catalog} onChange={(e) => setDraft({ ...draft, catalog: e.target.value })}><option value="men">Men</option><option value="women">Women</option><option value="unisex">Unisex</option></select></label>
        <label><span className="label">Description</span><input className="input" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></label>
        <Button variant="gold" icon={<Plus className="size-4" />} onClick={add}>Add</Button>
      </div>
      {rows === null ? <Spinner /> : (
        <div className="space-y-2">
          {rows.map((c) => (
            <div key={c.id} className="card grid gap-3 p-4 sm:grid-cols-[70px_1fr_140px_2fr_auto] sm:items-center">
              <input type="number" className="input px-3" value={c.sort_order} onChange={(e) => edit(c.id, { sort_order: Number(e.target.value) })} aria-label="Order" />
              <input className="input" value={c.name} onChange={(e) => edit(c.id, { name: e.target.value })} aria-label="Name" />
              <select className="input" value={c.catalog} onChange={(e) => edit(c.id, { catalog: e.target.value as Category['catalog'] })} aria-label="Catalogue"><option value="men">Men</option><option value="women">Women</option><option value="unisex">Unisex</option></select>
              <input className="input" value={c.description ?? ''} onChange={(e) => edit(c.id, { description: e.target.value })} aria-label="Description" />
              <div className="flex items-center gap-1"><span className="chip mr-1">{c.count} styles</span><Button size="sm" variant="secondary" icon={<Save className="size-4" />} onClick={() => save(c)}>Save</Button><button onClick={() => del(c)} aria-label="Delete" className="grid size-9 place-items-center rounded-xl text-rose hover:bg-surface-2"><Trash2 className="size-4" /></button></div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
