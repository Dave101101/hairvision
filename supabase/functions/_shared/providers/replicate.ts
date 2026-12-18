import { EditRequest, EditResult, ImageEditProvider, ProviderError } from './types.ts';

// Replicate — any instruction-based image editing model that takes
// { prompt, input_image } (default: FLUX.1 Kontext).
// Docs: https://replicate.com/black-forest-labs/flux-kontext-pro
export function replicateProvider(): ImageEditProvider {
  const token = Deno.env.get('REPLICATE_API_TOKEN') ?? '';
  const model = Deno.env.get('REPLICATE_MODEL') || 'black-forest-labs/flux-kontext-pro';
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  return {
    id: 'replicate',
    label: 'Replicate',
    model,
    isConfigured: () => token.length > 0,
    missingConfig: () => (token ? [] : ['REPLICATE_API_TOKEN']),
    edit(req: EditRequest, signal: AbortSignal): Promise<EditResult> {
      return run({ prompt: req.prompt, input_image: `data:${req.mimeType};base64,${req.imageBase64}`, aspect_ratio: 'match_input_image' }, signal);
    },
    generate(prompt: string, aspectRatio: string, signal: AbortSignal): Promise<EditResult> {
      return run({ prompt, aspect_ratio: aspectRatio }, signal);
    },
  };

  async function run(input: Record<string, string>, signal: AbortSignal): Promise<EditResult> {
      const res = await fetch(`https://api.replicate.com/v1/models/${model}/predictions`, {
        method: 'POST',
        signal,
        headers: { ...headers, Prefer: 'wait=55' },
        body: JSON.stringify({
          input: { ...input, output_format: 'png', safety_tolerance: 2 },
        }),
      });
      let pred = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 402) throw new ProviderError('Replicate account has no credit. Add billing at replicate.com.', 402, false);
        if (res.status === 429) throw new ProviderError('Replicate rate limit reached.', 429, true);
        throw new ProviderError(pred?.detail ?? `Replicate error ${res.status}`, 502, res.status >= 500);
      }
      const started = Date.now();
      while (['starting', 'processing'].includes(pred.status)) {
        if (Date.now() - started > 120_000) throw new ProviderError('Replicate timed out.', 504, true);
        await new Promise((r) => setTimeout(r, 2000));
        const poll = await fetch(pred.urls.get, { headers, signal });
        pred = await poll.json();
      }
      if (pred.status !== 'succeeded') throw new ProviderError(`Replicate generation ${pred.status}: ${pred.error ?? 'unknown error'}`, 502, true);
      const url = Array.isArray(pred.output) ? pred.output[0] : pred.output;
      if (typeof url !== 'string') throw new ProviderError('Replicate returned no image.', 502, true);
      const img = await fetch(url, { signal });
      if (!img.ok) throw new ProviderError('Could not download the generated image.', 502, true);
      return { bytes: new Uint8Array(await img.arrayBuffer()), mimeType: img.headers.get('content-type') ?? 'image/png', model };
  }
}
