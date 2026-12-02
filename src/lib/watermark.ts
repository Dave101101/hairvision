// D³ watermark — applied only when EXPORTING generated images. Originals are never watermarked,
// and stored generations stay clean so the admin can change watermark settings later.
import { loadImage } from './image';
import type { WatermarkSettings } from './types';

export async function watermarkImage(src: string, settings: WatermarkSettings): Promise<Blob> {
  const res = await fetch(src);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url);
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    if (settings.enabled && settings.text.trim()) drawWatermark(ctx, canvas.width, canvas.height, settings);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Export failed'))), 'image/jpeg', 0.94));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function drawWatermark(ctx: CanvasRenderingContext2D, w: number, h: number, s: WatermarkSettings) {
  const base = Math.min(w, h * 1.2);
  const size = Math.max(11, Math.round(base * s.scale));
  const margin = Math.round(base * s.margin);
  ctx.save();
  ctx.globalAlpha = Math.max(0.1, Math.min(1, s.opacity));
  ctx.font = `600 ${size}px Fraunces, Georgia, "Times New Roman", serif`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  if (s.shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = size * 0.35;
    ctx.shadowOffsetY = size * 0.06;
  }
  ctx.fillStyle = s.color;
  ctx.fillText(s.text, w - margin, h - margin);
  // fine rule above the text for a premium, signature-like feel
  const textWidth = ctx.measureText(s.text).width;
  ctx.shadowBlur = 0;
  ctx.globalAlpha *= 0.6;
  ctx.fillRect(w - margin - textWidth, h - margin - size * 1.15, Math.min(textWidth, size * 2.2), Math.max(1, size * 0.06));
  ctx.restore();
}
