import { Settings2 } from 'lucide-react';
import type { ReactNode } from 'react';

export function ConfigNotice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="card flex gap-4 border-dashed p-5">
      <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-2 text-accent"><Settings2 className="size-5" /></div>
      <div className="text-sm">
        <p className="font-semibold">{title}</p>
        <div className="mt-1 space-y-2 text-muted">{children}</div>
      </div>
    </div>
  );
}

export function SupabaseMissing() {
  return (
    <ConfigNotice title="Backend not connected">
      <p>Set <code className="rounded bg-surface-2 px-1">VITE_SUPABASE_URL</code> and <code className="rounded bg-surface-2 px-1">VITE_SUPABASE_ANON_KEY</code> (Vercel → Project → Settings → Environment Variables), then redeploy. See the README for full setup.</p>
    </ConfigNotice>
  );
}
