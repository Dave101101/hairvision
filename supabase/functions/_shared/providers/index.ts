import { ImageEditProvider } from './types.ts';
import { geminiProvider } from './gemini.ts';
import { replicateProvider } from './replicate.ts';
import { cloudflareProvider } from './cloudflare.ts';

const registry: Record<string, () => ImageEditProvider> = {
  gemini: geminiProvider,
  replicate: replicateProvider,
  cloudflare: cloudflareProvider,
};

export const providerIds = Object.keys(registry);

/** Returns the provider selected by the AI_PROVIDER secret (default: gemini). */
export function getProvider(): ImageEditProvider {
  const id = (Deno.env.get('AI_PROVIDER') || 'gemini').toLowerCase();
  const factory = registry[id];
  if (!factory) throw new Error(`Unknown AI_PROVIDER "${id}". Supported: ${providerIds.join(', ')}`);
  return factory();
}
