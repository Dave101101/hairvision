import { useCallback, useRef, useState } from 'react';
import { ChevronsLeftRight } from 'lucide-react';

/** Draggable before/after slider. Works with mouse, touch, pen and keyboard. */
export function CompareSlider({ before, after, beforeLabel = 'Original', afterLabel = 'HairVision', className = '' }: { before: string; after: string; beforeLabel?: string; afterLabel?: string; className?: string }) {
  const [pos, setPos] = useState(50);
  const ref = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const update = useCallback((clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    setPos(Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100)));
  }, []);

  return (
    <div ref={ref} className={`relative select-none overflow-hidden rounded-3xl bg-black touch-none ${className}`}
      onPointerDown={(e) => { dragging.current = true; (e.target as Element).setPointerCapture?.(e.pointerId); update(e.clientX); }}
      onPointerMove={(e) => dragging.current && update(e.clientX)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}>
      <img src={after} alt="Transformed" className="block h-full w-full object-contain" draggable={false} />
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        <img src={before} alt="Original" className="block h-full w-full object-contain" draggable={false} />
      </div>
      <span className="absolute left-3 top-3 rounded-full bg-black/50 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur">{beforeLabel}</span>
      <span className="absolute right-3 top-3 rounded-full gold-bg px-2.5 py-1 text-xs font-semibold text-[#1a120b]">{afterLabel}</span>
      <div className="absolute inset-y-0 w-0.5 bg-white/90 shadow-[0_0_12px_rgba(0,0,0,.5)]" style={{ left: `${pos}%` }}>
        <button role="slider" aria-label="Comparison position" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pos)}
          onKeyDown={(e) => { if (e.key === 'ArrowLeft') setPos((p) => Math.max(0, p - 5)); if (e.key === 'ArrowRight') setPos((p) => Math.min(100, p + 5)); }}
          className="absolute top-1/2 left-1/2 grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-[#1a120b] shadow-xl">
          <ChevronsLeftRight className="size-5" />
        </button>
      </div>
    </div>
  );
}
