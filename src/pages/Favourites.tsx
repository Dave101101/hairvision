import { useMemo, useState } from 'react';
import { FolderPlus, Heart } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { useToast } from '@/context/ToastContext';
import { StyleCard } from '@/components/StyleCard';
import { ButtonLink, EmptyState, PageHeader } from '@/components/ui';
import { cn } from '@/lib/cn';

export default function Favourites() {
  const { favourites, hairstyles, setFavouriteCollection } = useAppData();
  const toast = useToast();
  const [active, setActive] = useState('All');
  const collections = useMemo(() => ['All', ...new Set(favourites.map((f) => f.collection))], [favourites]);
  const list = favourites.filter((f) => active === 'All' || f.collection === active)
    .map((f) => ({ f, s: hairstyles.find((h) => h.id === f.hairstyle_id) })).filter((x) => x.s);

  return (
    <div>
      <PageHeader eyebrow="Look book" title="Favourite hairstyles" subtitle="Organise saved looks into collections — e.g. “Wedding”, “Next barber visit”." />
      {favourites.length === 0 ? (
        <EmptyState icon={<Heart className="size-6" />} title="No favourites yet" body="Tap the heart on any hairstyle to save it here." action={<ButtonLink to="/app/styles" variant="gold">Browse hairstyles</ButtonLink>} />
      ) : (
        <>
          <div className="no-scrollbar mb-5 flex gap-2 overflow-x-auto">
            {collections.map((c) => <button key={c} onClick={() => setActive(c)} className={cn('shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold', active === c ? 'border-transparent bg-text text-bg' : 'border-line text-muted hover:text-text')}>{c}</button>)}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {list.map(({ f, s }) => (
              <div key={f.hairstyle_id}>
                <StyleCard style={s!} />
                <label className="mt-1 flex items-center gap-2 px-2 text-xs text-muted">
                  <FolderPlus className="size-3.5" />
                  <select className="flex-1 bg-transparent py-1 font-semibold outline-none" value={f.collection} onChange={async (e) => {
                    let v = e.target.value;
                    if (v === '__new') { v = (prompt('New collection name') ?? '').trim().slice(0, 40); if (!v) return; }
                    await setFavouriteCollection(f.hairstyle_id, v); toast(`Moved to ${v}`, 'success');
                  }} aria-label="Collection">
                    {[...new Set([...collections.filter((c) => c !== 'All'), 'Saved'])].map((c) => <option key={c} value={c}>{c}</option>)}
                    <option value="__new">+ New collection…</option>
                  </select>
                </label>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
