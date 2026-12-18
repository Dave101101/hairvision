export const CONTACT_EMAIL = 'hairvisionsupport@gmail.com';

export default function Privacy() {
  const items: [string, string][] = [
    ['Face scanning', 'Facial landmark detection runs entirely in your browser using Google MediaPipe. The photo used for scanning is not uploaded. Only the resulting measurements and estimated face shape are saved to your account, and only if you are signed in.'],
    ['AI transformations', 'When you press Generate, your photo is sent over an encrypted connection to our server (a Supabase Edge Function) and then to our AI image provider, currently Cloudflare Workers AI (FLUX.2 model, which Cloudflare runs with zero data retention), solely to produce the edited image. The provider does not keep your photo or use it for training. API keys are kept on the server, never in the app.'],
    ['Storage', 'Generated images are stored in a private storage bucket only you can access via short-lived signed links. Original photos are not stored unless you turn on “Keep originals”. Photos are never shown to other users.'],
    ['Consent', 'We ask for consent before any photo is processed. You can withdraw consent in Settings at any time.'],
    ['Deletion', 'Delete individual results from History, or everything from Settings → Delete my data. Deletion removes the files from storage, not just from the list.'],
    ['Watermark', 'Downloaded results carry a small D³ signature. Your original photos are never watermarked.'],
  ];
  return (
    <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <p className="text-xs font-semibold uppercase tracking-[.2em] text-accent">Privacy</p>
      <h1 className="mt-3 text-5xl font-light">How HairVision treats your photos</h1>
      <p className="mt-4 text-lg text-muted">Plain language, no surprises.</p>
      <div className="mt-10 space-y-4">
        {items.map(([t, d]) => <section key={t} className="card p-6"><h2 className="text-xl">{t}</h2><p className="mt-2 text-muted">{d}</p></section>)}
        <section className="card p-6">
          <h2 className="text-xl">Contact</h2>
          <p className="mt-2 text-muted">
            Questions about your photos or data, or want your account closed completely? Email{' '}
            <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-accent underline break-all">{CONTACT_EMAIL}</a>. We reply within a few days.
          </p>
        </section>
      </div>
    </main>
  );
}
