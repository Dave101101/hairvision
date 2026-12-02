import { useState } from 'react';
import { Modal } from './Modal';
import { Button } from './ui';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';

const REASONS = [
  ['identity_changed', 'My face or features were changed'],
  ['poor_quality', 'Poor quality result'],
  ['wrong_style', 'Doesn’t look like the chosen style'],
  ['inappropriate', 'Inappropriate content'],
  ['catalogue_error', 'Catalogue information is wrong'],
  ['other', 'Something else'],
] as const;

export function ReportDialog({ open, onClose, generationId, hairstyleId, defaultReason = 'poor_quality' }: { open: boolean; onClose: () => void; generationId?: string; hairstyleId?: string; defaultReason?: string }) {
  const { user } = useAuth();
  const toast = useToast();
  const [reason, setReason] = useState(defaultReason);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!user) return;
    setBusy(true);
    const { error } = await supabase.from('reports').insert({ reporter_id: user.id, generation_id: generationId ?? null, hairstyle_id: hairstyleId ?? null, reason, details: details || null });
    setBusy(false);
    if (error) return toast(error.message, 'error');
    toast('Thanks — our team will review it.', 'success');
    setDetails('');
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title="Report an issue">
      <div className="space-y-2">
        {REASONS.map(([v, l]) => (
          <label key={v} className="flex cursor-pointer items-center gap-3 rounded-2xl border border-line p-3 text-sm has-[:checked]:border-accent has-[:checked]:bg-surface-2">
            <input type="radio" name="reason" value={v} checked={reason === v} onChange={() => setReason(v)} className="accent-[var(--accent)]" />{l}
          </label>
        ))}
        <textarea className="input mt-2 min-h-24" placeholder="Anything else we should know? (optional)" maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} />
      </div>
      <div className="mt-5 flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={submit}>Send report</Button></div>
    </Modal>
  );
}
