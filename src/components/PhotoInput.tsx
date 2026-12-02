import { useRef, useState } from 'react';
import { Camera, ImagePlus, Upload } from 'lucide-react';
import { Button } from './ui';
import { Modal } from './Modal';
import { CameraView } from './CameraView';
import { ACCEPTED_IMAGE_TYPES, fileToImage, MAX_UPLOAD_BYTES, resizeToDataUrl } from '@/lib/image';
import { useToast } from '@/context/ToastContext';

/** Upload or take a photo. Images are downscaled and re-encoded client-side (EXIF/GPS stripped). */
export function PhotoInput({ onPhoto, variant = 'full' }: { onPhoto: (dataUrl: string) => void; variant?: 'full' | 'buttons' }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const onFile = async (f?: File) => {
    if (!f) return;
    if (f.size > MAX_UPLOAD_BYTES) return toast('That photo is over 15 MB. Please choose a smaller one.', 'error');
    setBusy(true);
    try {
      const img = await fileToImage(f);
      onPhoto(resizeToDataUrl(img as HTMLImageElement & { width: number; height: number }, 1280));
    } catch {
      toast('Could not read that image. Try a JPEG or PNG (HEIC is supported on Safari only).', 'error');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const buttons = (
    <div className="flex flex-wrap gap-2">
      <Button variant="gold" icon={<Camera className="size-4" />} onClick={() => setCamera(true)}>Take a photo</Button>
      <Button variant="secondary" loading={busy} icon={<Upload className="size-4" />} onClick={() => fileRef.current?.click()}>Upload photo</Button>
    </div>
  );

  return (
    <>
      <input ref={fileRef} type="file" accept={ACCEPTED_IMAGE_TYPES} className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      {variant === 'buttons' ? buttons : (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); onFile(e.dataTransfer.files?.[0]); }}
          className="card grain relative flex aspect-[3/4] flex-col items-center justify-center gap-5 overflow-hidden border-dashed p-6 text-center sm:aspect-[4/3]">
          <div className="grid size-16 place-items-center rounded-3xl bg-surface-2 text-accent"><ImagePlus className="size-7" /></div>
          <div>
            <p className="font-display text-xl">Add your photo</p>
            <p className="mx-auto mt-1 max-w-xs text-sm text-muted">Front-facing, good light, hair visible, one person. Drag & drop works too.</p>
          </div>
          {buttons}
        </div>
      )}
      <Modal open={camera} onClose={() => setCamera(false)} title="Take a photo" wide>
        {camera && <CameraView onCapture={(d) => { setCamera(false); onPhoto(d); }} />}
      </Modal>
    </>
  );
}
