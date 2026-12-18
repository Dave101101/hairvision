import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, ImagePlus, Pencil, Plus, Search, Sparkles, Star, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAppData } from '@/context/AppDataContext';
import { useToast } from '@/context/ToastContext';
import { Button, PageHeader, Spinner, Toggle } from '@/components/ui';
import { Modal } from '@/components/Modal';
import { StyleArt } from '@/components/StyleArt';
import { dataUrlToBlob, fileToImage, resizeToDataUrl } from '@/lib/image';
import { FACE_SHAPES, LENGTH_LABEL, MAINT_LABEL, TEXTURE_LABEL, type Category, type Hairstyle } from '@/lib/types';
import { cn } from '@/lib/cn';
import { createStylePhoto } from '@/lib/api';
import { AiPhotoBatch, saveAiPhoto } from './AiPhotoBatch';

const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').replace(/[\s_/]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');

const EMPTY: Omit<Hairstyle, 'id'> = { slug: '', name: '', category_id: '', catalog: 'unisex', description: '', image_url: null, length: 'short', texture: 'any', maintenance: 'medium', tags: [], suits_face_shapes: [], region: null, prompt_hint: null, is_featured: false, is_active: true, popularity: 0 };

export default function AdminHairstyles() {
  const { reloadCatalog } = useAppData();
  const toast = useToast();
  const [rows, setRows] = useState<Hairstyle[] | null>(null);
  const [cats, setCats] = useState<Category[]>([]);
  const [q, setQ] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [editing, setEditing] = useState<(Omit<Hairstyle, 'id'> & { id?: string }) | null>(null);
  const [batchOpen, setBatchOpen] = useState(false);

  const load = useCallback(async () => {
    const [h, c] = await Promise.all([
      supabase.from('hairstyles').select('*').order('name').limit(2000),
      supabase.from('hairstyle_categories').select('*').order('sort_order'),
    ]);
    if (h.error) toast(h.error.message, 'error');
    setRows((h.data as Hairstyle[]) ?? []);
    setCats((c.data as Category[]) ?? []);
  }, [toast]);
  useEffect(() => { load(); }, [load]);

  const after = async (msg: string) => { toast(msg, 'success'); await load(); reloadCatalog(); };

  const patch = async (h: Hairstyle, p: Partial<Hairstyle>) => {
    const { error } = await supabase.from('hairstyles').update(p).eq('id', h.id);
    if (error) return toast(error.message, 'error');
    after('Updated');
  };

  const del = async (h: Hairstyle) => {
    if (!confirm(`Delete “${h.name}”? Favourites of this style are removed; past generations keep their images.`)) return;
    const { error } = await supabase.from('hairstyles').delete().eq('id', h.id);
    if (error) return toast(error.message, 'error');
    after('Hairstyle deleted');
  };

  const list = useMemo(() => (rows ?? []).filter((h) => (!catFilter || h.category_id === catFilter) && (!q || h.name.toLowerCase().includes(q.toLowerCase()) || h.tags.some((t) => t.includes(q.toLowerCase())))), [rows, q, catFilter]);

  return (
    <div>
      <PageHeader eyebrow="Admin" title="Hairstyles" subtitle={rows ? `${rows.length} styles · ${rows.filter((r) => r.is_featured).length} featured · ${rows.filter((r) => !r.is_active).length} hidden` : undefined}
        actions={<div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon={<Sparkles className="size-4" />} onClick={() => setBatchOpen(true)} disabled={!rows}>AI photos</Button>
          <Button variant="gold" icon={<Plus className="size-4" />} onClick={() => setEditing({ ...EMPTY, category_id: cats[0]?.id ?? '' })}>Add hairstyle</Button>
        </div>} />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <label className="relative flex-1"><Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" /><input className="input pl-10" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <select className="input sm:w-64" value={catFilter} onChange={(e) => setCatFilter(e.target.value)}><option value="">All categories</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.catalog})</option>)}</select>
      </div>
      {rows === null ? <Spinner /> : (
        <div className="card divide-y divide-line">
          {list.map((h) => (
            <div key={h.id} className={cn('flex items-center gap-3 p-3', !h.is_active && 'opacity-50')}>
              <div className="size-14 shrink-0 overflow-hidden rounded-xl"><StyleArt style={h} showBadge={false} /></div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{h.name} {h.is_featured && <Star className="inline size-3.5 fill-accent text-accent" />}</p>
                <p className="truncate text-xs text-muted">{cats.find((c) => c.id === h.category_id)?.name} · {h.catalog} · {LENGTH_LABEL[h.length]} · {h.image_url ? 'has photo' : 'no photo'}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                <IconBtn label={h.is_featured ? 'Unfeature' : 'Feature'} onClick={() => patch(h, { is_featured: !h.is_featured })}><Star className={cn('size-4', h.is_featured && 'fill-accent text-accent')} /></IconBtn>
                <IconBtn label={h.is_active ? 'Hide' : 'Show'} onClick={() => patch(h, { is_active: !h.is_active })}>{h.is_active ? <Eye className="size-4" /> : <EyeOff className="size-4" />}</IconBtn>
                <IconBtn label="Edit" onClick={() => setEditing(h)}><Pencil className="size-4" /></IconBtn>
                <IconBtn label="Delete" onClick={() => del(h)}><Trash2 className="size-4 text-rose" /></IconBtn>
              </div>
            </div>
          ))}
          {list.length === 0 && <p className="p-8 text-center text-sm text-muted">No hairstyles. If this is a new project, run the seed migration.</p>}
        </div>
      )}
      <Modal open={batchOpen} onClose={() => setBatchOpen(false)} title="AI catalogue photos" wide>
        {batchOpen && rows && <AiPhotoBatch styles={rows} onChanged={() => { load(); reloadCatalog(); }} />}
      </Modal>
      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Edit hairstyle' : 'New hairstyle'} wide>
        {editing && <Editor value={editing} cats={cats} onCancel={() => setEditing(null)} onSaved={(m) => { setEditing(null); after(m); }} />}
      </Modal>
    </div>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return <button onClick={onClick} aria-label={label} title={label} className="grid size-9 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-text">{children}</button>;
}

function Editor({ value, cats, onCancel, onSaved }: { value: Omit<Hairstyle, 'id'> & { id?: string }; cats: Category[]; onCancel: () => void; onSaved: (msg: string) => void }) {
  const toast = useToast();
  const [v, setV] = useState(value);
  const [tags, setTags] = useState(value.tags.join(', '));
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) => setV((x) => ({ ...x, [k]: val }));

  const upload = async (f?: File) => {
    if (!f) return;
    setUploading(true);
    try {
      const data = resizeToDataUrl(await fileToImage(f) as HTMLImageElement & { width: number; height: number }, 900, 'image/webp', 0.86);
      const path = `${slugify(v.name || 'style')}-${Date.now()}.webp`;
      const { error } = await supabase.storage.from('hairstyle-images').upload(path, await dataUrlToBlob(data), { contentType: 'image/webp' });
      if (error) throw error;
      set('image_url', supabase.storage.from('hairstyle-images').getPublicUrl(path).data.publicUrl);
    } catch (e) { toast((e as Error).message, 'error'); } finally { setUploading(false); }
  };

  const aiPhoto = async () => {
    if (!v.id) return;
    setAiBusy(true);
    try {
      const { image } = await createStylePhoto(v.id);
      set('image_url', await saveAiPhoto(v.slug || slugify(v.name), image));
      toast('AI photo created. Tap “Save hairstyle” to keep it.', 'success');
    } catch (e) { toast((e as Error).message, 'error'); } finally { setAiBusy(false); }
  };

  const save = async () => {
    if (!v.name.trim() || !v.category_id) return toast('Name and category are required', 'error');
    setBusy(true);
    const row = { ...v, slug: v.slug || slugify(v.name), tags: tags.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean), region: v.region || null, prompt_hint: v.prompt_hint || null };
    const { id, ...rest } = row;
    const { error } = id ? await supabase.from('hairstyles').update(rest).eq('id', id) : await supabase.from('hairstyles').insert(rest);
    setBusy(false);
    if (error) return toast(error.message, 'error');
    onSaved(id ? 'Hairstyle updated' : 'Hairstyle added');
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-4">
        <div className="relative w-28 shrink-0">
          <div className="aspect-[4/5] overflow-hidden rounded-2xl"><StyleArt style={{ ...v, id: 'preview', slug: v.slug || 'preview' } as Hairstyle} showBadge={false} /></div>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
          <Button size="sm" variant="secondary" className="mt-2 w-full" loading={uploading} icon={<ImagePlus className="size-4" />} onClick={() => fileRef.current?.click()}>Photo</Button>
          {v.id && <Button size="sm" variant="secondary" className="mt-2 w-full" loading={aiBusy} icon={<Sparkles className="size-4" />} onClick={aiPhoto}>AI photo</Button>}
          {v.image_url && <button onClick={() => set('image_url', null)} className="mt-1 w-full text-center text-xs text-muted underline">Remove photo</button>}
        </div>
        <div className="grid flex-1 gap-3 sm:grid-cols-2">
          <L label="Name"><input className="input" value={v.name} onChange={(e) => set('name', e.target.value)} /></L>
          <L label="Slug"><input className="input" value={v.slug} placeholder={slugify(v.name)} onChange={(e) => set('slug', slugify(e.target.value))} /></L>
          <L label="Category"><select className="input" value={v.category_id} onChange={(e) => { const c = cats.find((x) => x.id === e.target.value); set('category_id', e.target.value); if (c) set('catalog', c.catalog); }}>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></L>
          <L label="Catalogue"><select className="input" value={v.catalog} onChange={(e) => set('catalog', e.target.value as Hairstyle['catalog'])}><option value="men">Men</option><option value="women">Women</option><option value="unisex">Unisex / gender-neutral</option></select></L>
        </div>
      </div>
      <L label="Description"><textarea className="input min-h-20" value={v.description} onChange={(e) => set('description', e.target.value)} /></L>
      <div className="grid gap-3 sm:grid-cols-3">
        <L label="Length"><select className="input" value={v.length} onChange={(e) => set('length', e.target.value as Hairstyle['length'])}>{Object.entries(LENGTH_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></L>
        <L label="Texture"><select className="input" value={v.texture} onChange={(e) => set('texture', e.target.value as Hairstyle['texture'])}>{Object.entries(TEXTURE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></L>
        <L label="Maintenance"><select className="input" value={v.maintenance} onChange={(e) => set('maintenance', e.target.value as Hairstyle['maintenance'])}>{Object.entries(MAINT_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></L>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <L label="Tags (comma separated)"><input className="input" value={tags} onChange={(e) => setTags(e.target.value)} /></L>
        <L label="Region (optional)"><input className="input" value={v.region ?? ''} onChange={(e) => set('region', e.target.value)} placeholder="e.g. Nigeria (Yoruba)" /></L>
      </div>
      <div>
        <span className="label">Suits face shapes</span>
        <div className="flex flex-wrap gap-2">{FACE_SHAPES.map((s) => { const on = v.suits_face_shapes.includes(s); return <button key={s} type="button" onClick={() => set('suits_face_shapes', on ? v.suits_face_shapes.filter((x) => x !== s) : [...v.suits_face_shapes, s])} className={cn('rounded-full border px-3 py-1 text-xs font-semibold capitalize', on ? 'border-transparent bg-text text-bg' : 'border-line text-muted')}>{s}</button>; })}</div>
      </div>
      <L label="AI prompt hint (optional, admin only)"><textarea className="input min-h-16" value={v.prompt_hint ?? ''} onChange={(e) => set('prompt_hint', e.target.value)} placeholder="Extra instructions for the AI, e.g. 'braids are waist length with gold cuffs'" /></L>
      <div className="grid gap-3 sm:grid-cols-2">
        <Toggle checked={v.is_featured} onChange={(b) => set('is_featured', b)} label="Featured" />
        <Toggle checked={v.is_active} onChange={(b) => set('is_active', b)} label="Visible to users" />
      </div>
      <div className="flex justify-end gap-2 border-t border-line pt-4"><Button variant="ghost" onClick={onCancel}>Cancel</Button><Button variant="gold" loading={busy} onClick={save}>Save hairstyle</Button></div>
    </div>
  );
}

function L({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="label">{label}</span>{children}</label>;
}
