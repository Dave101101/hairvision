import { EditRequest, EditResult, ImageEditProvider, ProviderError } from './types.ts';
import { decodeBase64 } from 'jsr:@std/encoding@1/base64';

// Cloudflare Workers AI — FLUX.2 [klein] (image generation + editing).
// Free plan: 10,000 neurons/day (≈ 90 images), no card needed.
// Docs: https://developers.cloudflare.com/workers-ai/models/flux-2-klein-4b/
export function cloudflareProvider(): ImageEditProvider {
  const account = Deno.env.get('CLOUDFLARE_ACCOUNT_ID') ?? '';
  const token = Deno.env.get('CLOUDFLARE_API_TOKEN') ?? '';
  const model = Deno.env.get('CLOUDFLARE_MODEL') || '@cf/black-forest-labs/flux-2-klein-4b';
  // Preferred: a tiny Worker with an AI binding (see cloudflare/hairvision-ai.js), so no API token is needed.
  const workerUrl = Deno.env.get('CLOUDFLARE_WORKER_URL') ?? '';
  const workerKey = Deno.env.get('CLOUDFLARE_WORKER_KEY') ?? '';
  const viaWorker = workerUrl.length > 0 && workerKey.length > 0;

  async function run(form: FormData, signal: AbortSignal): Promise<EditResult> {
    const res = viaWorker
      ? await fetch(`${workerUrl.replace(/\/$/, '')}/?model=${encodeURIComponent(model)}`, { method: 'POST', signal, headers: { 'x-hv-key': workerKey }, body: form })
      : await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${model}`, {
        method: 'POST',
        signal,
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json?.success === false) {
      const msg = json?.errors?.map((e: { message: string }) => e.message).join('; ') || `Cloudflare error ${res.status}`;
      console.error('Cloudflare AI error:', res.status, msg);
      if (res.status === 429 || /neuron|daily|limit|quota/i.test(msg)) {
        throw new ProviderError('Today’s free AI allowance has been used up. It resets every day at 1am (Nigeria time). Please try again tomorrow.', 429, false);
      }
      if (res.status === 401 || res.status === 403) throw new ProviderError('The AI service is not set up correctly. (Admin: check the Cloudflare worker URL/key or API token secrets.)', 503, false);
      throw new ProviderError('The AI service could not create this image. Please try again.', 502, true);
    }
    const b64: string | undefined = json?.result?.image ?? json?.image;
    if (!b64) throw new ProviderError('The AI service returned no image. Please try again.', 502, true);
    const mimeType = b64.startsWith('/9j/') ? 'image/jpeg' : b64.startsWith('UklG') ? 'image/webp' : 'image/png';
    return { bytes: decodeBase64(b64), mimeType, model };
  }

  // Output size: long edge 1024, both sides multiples of 16.
  const dims = (w: number, h: number) => {
    const s = 1024 / Math.max(w, h);
    const r = (n: number) => Math.max(256, Math.round((n * s) / 16) * 16);
    return [r(w), r(h)];
  };

  return {
    id: 'cloudflare',
    label: 'Cloudflare Workers AI',
    model,
    isConfigured: () => viaWorker || (account.length > 0 && token.length > 0),
    missingConfig: () => (viaWorker ? [] : [...(account ? [] : ['CLOUDFLARE_ACCOUNT_ID']), ...(token ? [] : ['CLOUDFLARE_API_TOKEN'])]),
    edit(req: EditRequest, signal: AbortSignal) {
      // FLUX.2 [klein] needs reference images under 512×512, so the app sends a small copy.
      const src = req.small;
      if (!src) throw new ProviderError('Please update the app (refresh the page) and try again.', 400, false);
      const [w, h] = dims(src.width, src.height);
      const form = new FormData();
      form.append('prompt', `Edit image 0. ${req.prompt}`);
      form.append('input_image_0', new Blob([decodeBase64(src.base64)], { type: src.mimeType }), 'photo.jpg');
      form.append('width', String(w));
      form.append('height', String(h));
      return run(form, signal);
    },
    generate(prompt: string, aspectRatio: string, signal: AbortSignal) {
      const [aw, ah] = aspectRatio.split(':').map(Number);
      const [w, h] = dims(aw || 1, ah || 1);
      const form = new FormData();
      form.append('prompt', prompt);
      form.append('width', String(w));
      form.append('height', String(h));
      return run(form, signal);
    },
  };
}
