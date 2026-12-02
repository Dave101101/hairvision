// Client-side image helpers: resize/compress before upload, load, download.

export async function fileToImage(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    return await loadImage(url);
  } finally {
    // revoke after decode
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export function loadImage(src: string, crossOrigin = false): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image'));
    img.src = src;
  });
}

/** Downscale to maxSize on the long edge and re-encode (also strips EXIF/GPS metadata). */
export function resizeToDataUrl(source: CanvasImageSource & { width: number; height: number }, maxSize = 1280, type = 'image/jpeg', quality = 0.9, mirror = false) {
  const w = (source as HTMLImageElement).naturalWidth || (source as HTMLVideoElement).videoWidth || source.width;
  const h = (source as HTMLImageElement).naturalHeight || (source as HTMLVideoElement).videoHeight || source.height;
  const scale = Math.min(1, maxSize / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d')!;
  if (mirror) {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL(type, quality);
}

export async function dataUrlToBlob(dataUrl: string) {
  return (await fetch(dataUrl)).blob();
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const ACCEPTED_IMAGE_TYPES = 'image/jpeg,image/png,image/webp,image/heic,image/heif';
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
