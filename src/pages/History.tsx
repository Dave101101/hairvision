import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Clock, Download, Maximize2, Trash2, Wand2, X } from 'lucide-react';
import { useGenerations, type GenerationWithUrls } from '@/lib/useGenerations';
import { useAppData } from '@/context/AppDataContext';
import { useToast } from '@/context/ToastContext';
import { Button, ButtonLink, EmptyState, PageHeader, Segmented } from '@/components/ui';
import { Modal } from '@/components/Modal';
import { CompareSlider } from '@/components/CompareSlider';
import { watermarkImage } from '@/lib/watermark';
import { downloadBlob } from '@/lib/image';
import { timeAgo } from '@/lib/cn';

export default function History() {
  const { items, loading, remove } = useGenerations(200);
  const { watermark } = useAppData();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState<GenerationWithUrls | null>(null);
  const [kind, setKind] = useState<'all' | 'hairstyle' | 'colour'>('all');
  const [confirm, setConfirm] = useState<GenerationWithUrls | null>(null);

  useEffect(() => {
    const id = params.get('open');
    if (id && items.length) setOpen(items.find((g) => g.id === id) ?? null);
  }, [params, items]);

  const list = items.filter((g) => kind === 'all' || g.kind === kind);
  const title = (g: GenerationWithUrls) => g.hairstyles?.name ?? g.colour?.name ?? 'Look';

  const download = async (g: GenerationWithUrls) => {
    if (!g.resultUrl) return;
    try { downloadBlob(await watermarkImage(g.resultUrl, watermark), `hairvision-${g.id.slice(0, 8)}.jpg`); }
    catch { toast('Download failed', 'error'); }
  };

  const doDelete = async (g: GenerationWithUrls) => {
    const { error } = await remove(g);
    setConfirm(null);
    if (error) return toast(error, 'error');
    if (open?.id === g.id) close();
    toast('Deleted permanently', 'success');
  };

  const close = () => { setOpen(null); const p = new URLSearchParams(params); p.delete('open'); setParams(p, { replace: true }); };

  return (
    <div>
      <PageHeader eyebrow="Your looks" title="Generation history" subtitle="Every transformation is private to you. Delete anything, anytime."
        actions={<Segmented value={kind} onChange={setKind} options={[{ value: 'all', label: 'All' }, { value: 'hairstyle', label: 'Styles' }, { value: 'colour', label: 'Colours' }]} />} />
      {loading ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton aspect-[4/5] rounded-3xl" />)}</div>
        : list.length === 0 ? <EmptyState icon={<Clock className="size-6" />} title="No looks yet" body="Generate a transformation in the studio and it will be saved here." action={<ButtonLink to="/app/studio" variant="gold" icon={<Wand2 className="size-4" />}>Open the studio</ButtonLink>} />
          : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {list.map((g) => (
                <div key={g.id} className="group relative overflow-hidden rounded-3xl bg-surface-2">
                  <button onClick={() => setOpen(g)} className="block w-full">{g.resultUrl ? <img src={g.resultUrl} alt={title(g)} loading="lazy" className="aspect-[4/5] w-full object-cover transition duration-500 group-hover:scale-105" /> : <div className="aspect-[4/5]" />}</button>
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 p-3 text-white">
                    <p className="truncate font-display">{title(g)}</p>
                    <p className="text-xs text-white/60">{timeAgo(g.created_at)}{g.original_path ? ' · with original' : ''}</p>
                  </div>
                  <div className="absolute right-2 top-2 flex gap-1.5 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
                    <button onClick={() => download(g)} aria-label="Download" className="grid size-9 place-items-center rounded-full bg-black/50 text-white backdrop-blur"><Download className="size-4" /></button>
                    <button onClick={() => setConfirm(g)} aria-label="Delete" className="grid size-9 place-items-center rounded-full bg-black/50 text-white backdrop-blur"><Trash2 className="size-4" /></button>
                  </div>
                </div>
              ))}
            </div>
          )}

      <Modal open={!!open} onClose={close} bare>
        {open && (
          <div className="flex h-[100dvh] w-screen flex-col bg-black p-3 text-white sm:p-6">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div><p className="font-display text-xl">{title(open)}</p><p className="text-xs text-white/60">{new Date(open.created_at).toLocaleString()} · {open.provider}</p></div>
              <div className="flex gap-2">
                <Button size="sm" variant="gold" icon={<Download className="size-4" />} onClick={() => download(open)}>Download</Button>
                <Button size="sm" variant="danger" icon={<Trash2 className="size-4" />} onClick={() => setConfirm(open)}>Delete</Button>
                <button onClick={close} aria-label="Close" className="grid size-9 place-items-center rounded-full bg-white/15"><X className="size-5" /></button>
              </div>
            </div>
            <div className="min-h-0 flex-1">
              {open.originalUrl && open.resultUrl ? <CompareSlider before={open.originalUrl} after={open.resultUrl} className="mx-auto h-full max-w-5xl" afterLabel={title(open)} />
                : open.resultUrl && <img src={open.resultUrl} alt={title(open)} className="mx-auto h-full max-w-full rounded-3xl object-contain" />}
            </div>
            {!open.originalUrl && <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-white/50"><Maximize2 className="size-3" />Turn on “Keep originals” in Settings to compare before & after here.</p>}
          </div>
        )}
      </Modal>

      <Modal open={!!confirm} onClose={() => setConfirm(null)} title="Delete this look?">
        <p className="text-sm text-muted">The generated image{confirm?.original_path ? ' and its stored original' : ''} will be permanently deleted from our storage. This can’t be undone.</p>
        <div className="mt-6 flex justify-end gap-2"><Button variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button><Button variant="danger" onClick={() => confirm && doDelete(confirm)}>Delete permanently</Button></div>
      </Modal>
    </div>
  );
}
