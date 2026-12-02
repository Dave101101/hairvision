import { useState } from 'react';
import { ShieldCheck, Cpu, Cloud, Trash2 } from 'lucide-react';
import { Modal } from './Modal';
import { Button } from './ui';
import { useAuth } from '@/context/AuthContext';

const KEY = 'hv-local-consent';

/** Consent for face processing. Local scanning consent is per-session; AI generation consent is saved on the profile. */
export function useFaceConsent() {
  const { profile, updateProfile, user } = useAuth();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<(() => void) | null>(null);
  const local = (() => { try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; } })();
  const granted = user ? !!profile?.face_consent : local;

  const request = (then: () => void) => {
    if (granted) return then();
    setPending(() => then);
    setOpen(true);
  };

  const accept = async () => {
    try { sessionStorage.setItem(KEY, '1'); } catch { /* ignore */ }
    if (user) await updateProfile({ face_consent: true, face_consent_at: new Date().toISOString() });
    setOpen(false);
    pending?.();
    setPending(null);
  };

  const dialog = (
    <Modal open={open} onClose={() => setOpen(false)} title="Before we look at your photo">
      <div className="space-y-4 text-sm">
        <Item icon={<Cpu className="size-4" />} title="Face scanning stays on your device">Facial landmarks are detected in your browser with Google MediaPipe. Only the resulting measurements (e.g. “oval, 0.82 jaw ratio”) are saved to your account — never the photo.</Item>
        <Item icon={<Cloud className="size-4" />} title="AI transformations use a secure AI provider">When you press Generate, your photo is sent over HTTPS to our server and the configured AI image provider to create the new hairstyle. Results are stored privately in your account.</Item>
        <Item icon={<ShieldCheck className="size-4" />} title="Originals are not kept by default">We only store your original photo if you switch on “Keep originals” in Settings, so you can compare later.</Item>
        <Item icon={<Trash2 className="size-4" />} title="You stay in control">Delete any result, or all your data, at any time from History or Settings.</Item>
      </div>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={() => setOpen(false)}>Not now</Button>
        <Button variant="gold" onClick={accept}>I agree, continue</Button>
      </div>
    </Modal>
  );

  return { granted, request, dialog };
}

function Item({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <div className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-surface-2 text-accent">{icon}</div>
      <div><p className="font-semibold">{title}</p><p className="mt-0.5 text-muted">{children}</p></div>
    </div>
  );
}
