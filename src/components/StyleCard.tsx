import { Heart, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import type { Hairstyle } from '@/lib/types';
import { LENGTH_LABEL, MAINT_LABEL } from '@/lib/types';
import { StyleArt } from './StyleArt';
import { useAppData } from '@/context/AppDataContext';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/lib/cn';

export function StyleCard({ style, score, onSelect, selected, compact }: { style: Hairstyle; score?: number | null; onSelect?: (s: Hairstyle) => void; selected?: boolean; compact?: boolean }) {
  const { isFavourite, toggleFavourite } = useAppData();
  const toast = useToast();
  const fav = isFavourite(style.id);

  const body = (
    <>
      <div className={cn('relative overflow-hidden rounded-[1.35rem]', compact ? 'aspect-square' : 'aspect-[4/5]')}>
        <StyleArt style={style} className="transition duration-700 group-hover:scale-[1.04]" showBadge={false} />
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 to-transparent" />
        {typeof score === 'number' && (
          <span className="absolute right-2.5 top-2.5 rounded-full bg-white/90 px-2 py-0.5 text-xs font-bold text-[#1a120b] shadow">{score}<span className="font-medium opacity-60">/100</span></span>
        )}
        {style.is_featured && !compact && typeof score !== 'number' && (
          <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full gold-bg px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#1a120b]"><Sparkles className="size-3" />Featured</span>
        )}
        <div className={cn('absolute bottom-3 left-3 text-white', compact ? 'right-3' : 'right-12')}>
          <h3 className={cn('line-clamp-2 font-display leading-tight', compact ? 'text-sm' : 'text-base sm:text-lg')}>{style.name}</h3>
          {!compact && <p className="mt-0.5 truncate text-xs text-white/70">{LENGTH_LABEL[style.length]} · {MAINT_LABEL[style.maintenance]} upkeep</p>}
        </div>
      </div>
    </>
  );

  return (
    <motion.div layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className={cn('group relative rounded-[1.5rem] p-1 transition', selected ? 'bg-accent/20 ring-2 ring-accent' : 'hover:bg-surface-2')}>
      {onSelect ? (
        <button onClick={() => onSelect(style)} className="block w-full text-left" aria-pressed={selected}>{body}</button>
      ) : (
        <Link to={`/app/styles/${style.slug}`} className="block">{body}</Link>
      )}
      {!compact && (
        <button
          onClick={async (e) => {
            e.preventDefault();
            const r = await toggleFavourite(style.id);
            if (r.error) toast(r.error, 'error');
            else toast(r.added ? `Saved ${style.name} to favourites` : 'Removed from favourites', 'success');
          }}
          aria-label={fav ? `Remove ${style.name} from favourites` : `Save ${style.name} to favourites`}
          className="absolute bottom-5 right-4 grid size-9 place-items-center rounded-full bg-black/35 text-white backdrop-blur transition hover:bg-black/55"
        >
          <Heart className={cn('size-4', fav && 'fill-rose text-rose')} />
        </button>
      )}
    </motion.div>
  );
}
