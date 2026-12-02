import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { useAuth } from '@/context/AuthContext';
import { StyleCard } from '@/components/StyleCard';
import { EmptyState, PageHeader, Segmented } from '@/components/ui';
import { scoreHairstyle } from '@/lib/compatibility';
import { LENGTH_LABEL, MAINT_LABEL, TEXTURE_LABEL, type HairLength, type HairTexture, type Maintenance } from '@/lib/types';
import { cn } from '@/lib/cn';

type CatTab = 'all' | 'men' | 'women';

export default function Catalog() {
  const { hairstyles, categories, latestScan, catalogSource, catalogLoading } = useAppData();
  const { profile } = useAuth();
  const [params, setParams] = useSearchParams();
  const [showFilters, setShowFilters] = useState(false);
  const catalog = (params.get('catalog') as CatTab) ?? profile?.catalog_preference ?? 'all';
  const category = params.get('category') ?? '';
  const q = params.get('q') ?? '';
  const length = params.get('length') as HairLength | null;
  const texture = params.get('texture') as HairTexture | null;
  const maint = params.get('maintenance') as Maintenance | null;
  const sort = params.get('sort') ?? 'popular';

  const set = (k: string, v: string | null) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v); else p.delete(k);
    if (k === 'catalog') p.delete('category');
    setParams(p, { replace: true });
  };

  const visibleCats = categories.filter((c) => catalog === 'all' || c.catalog === catalog || c.catalog === 'unisex');
  const results = useMemo(() => {
    const ql = q.trim().toLowerCase();
    const cat = categories.find((c) => c.slug === category);
    let list = hairstyles.filter((h) =>
      (catalog === 'all' || h.catalog === catalog || h.catalog === 'unisex') &&
      (!cat || h.category_id === cat.id) &&
      (!length || h.length === length) &&
      (!texture || h.texture === texture) &&
      (!maint || h.maintenance === maint) &&
      (!ql || h.name.toLowerCase().includes(ql) || h.tags.some((t) => t.includes(ql)) || (h.region ?? '').toLowerCase().includes(ql) || h.description.toLowerCase().includes(ql)),
    );
    const scored = list.map((h) => ({ h, s: scoreHairstyle(h, latestScan, profile?.preferences ?? null).total }));
    if (sort === 'az') scored.sort((a, b) => a.h.name.localeCompare(b.h.name));
    else if (sort === 'match') scored.sort((a, b) => b.s - a.s);
    else scored.sort((a, b) => Number(b.h.is_featured) - Number(a.h.is_featured) || b.h.popularity - a.h.popularity);
    return scored;
  }, [hairstyles, categories, catalog, category, length, texture, maint, q, sort, latestScan, profile]);

  const activeFilters = [length, texture, maint].filter(Boolean).length;

  return (
    <div>
      <PageHeader eyebrow="Hairstyle library" title={catalog === 'men' ? "Men's hairstyles" : catalog === 'women' ? "Women's hairstyles" : 'All hairstyles'}
        subtitle={`${results.length} of ${hairstyles.length} styles${catalogSource === 'offline' && !catalogLoading ? ' · offline catalogue' : ''}`}
        actions={<Segmented value={catalog} onChange={(v) => set('catalog', v)} options={[{ value: 'all', label: 'All' }, { value: 'men', label: 'Men' }, { value: 'women', label: 'Women' }]} />} />

      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-30 -mx-4 space-y-3 bg-bg/90 px-4 py-3 backdrop-blur-xl md:top-0 md:mx-0 md:px-0">
        <div className="flex gap-2">
          <label className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input className="input pl-10" placeholder="Search knotless, fade, Yoruba, locs…" value={q} onChange={(e) => set('q', e.target.value || null)} aria-label="Search hairstyles" />
          </label>
          <button onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters} className={cn('relative flex items-center gap-2 rounded-2xl border px-4 text-sm font-semibold', showFilters ? 'border-text bg-text text-bg' : 'border-line bg-surface')}>
            <SlidersHorizontal className="size-4" /><span className="hidden sm:inline">Filters</span>
            {activeFilters > 0 && <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full gold-bg text-[10px] text-[#1a120b]">{activeFilters}</span>}
          </button>
        </div>
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
          <Chip active={!category} onClick={() => set('category', null)}>All categories</Chip>
          {visibleCats.map((c) => <Chip key={c.id} active={category === c.slug} onClick={() => set('category', category === c.slug ? null : c.slug)}>{c.name}</Chip>)}
        </div>
        {showFilters && (
          <div className="card grid gap-4 p-4 sm:grid-cols-4">
            <Select label="Length" value={length ?? ''} onChange={(v) => set('length', v)} options={Object.entries(LENGTH_LABEL)} />
            <Select label="Texture" value={texture ?? ''} onChange={(v) => set('texture', v)} options={Object.entries(TEXTURE_LABEL)} />
            <Select label="Maintenance" value={maint ?? ''} onChange={(v) => set('maintenance', v)} options={Object.entries(MAINT_LABEL)} />
            <Select label="Sort by" value={sort} onChange={(v) => set('sort', v)} options={[['popular', 'Popular & featured'], ['match', 'Best match for me'], ['az', 'A–Z']]} noAny />
            {activeFilters > 0 && <button onClick={() => { const p = new URLSearchParams(params); ['length', 'texture', 'maintenance'].forEach((k) => p.delete(k)); setParams(p); }} className="flex items-center gap-1 text-sm font-semibold text-muted hover:text-text sm:col-span-4"><X className="size-4" />Clear filters</button>}
          </div>
        )}
      </div>

      {catalogLoading && results.length === 0 ? (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton aspect-[4/5] rounded-3xl" />)}</div>
      ) : results.length === 0 ? (
        <div className="mt-6"><EmptyState icon={<Search className="size-6" />} title="No styles match" body="Try a different search or clear some filters." /></div>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {results.map(({ h, s }) => <StyleCard key={h.id} style={h} score={sort === 'match' ? s : undefined} />)}
        </div>
      )}
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button onClick={onClick} aria-pressed={active} className={cn('shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition', active ? 'border-transparent bg-text text-bg' : 'border-line bg-surface text-muted hover:text-text')}>{children}</button>;
}

function Select({ label, value, onChange, options, noAny }: { label: string; value: string; onChange: (v: string | null) => void; options: [string, string][]; noAny?: boolean }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <select className="input py-2.5" value={value} onChange={(e) => onChange(e.target.value || null)}>
        {!noAny && <option value="">Any</option>}
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}
