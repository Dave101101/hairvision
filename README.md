# HairVision AI — D³ Hairstyle Studio

A premium AI hairstyle studio. Users scan their faces, explore 131 hairstyles (with a strong focus on Nigerian and African styles), get explained compatibility scores, and generate AI hair and colour transformations that preserve their identity.

**Crafted by D³ — Dave De Developer.**

| Layer | Tech |
|---|---|
| Frontend | React 18, Vite 5, TypeScript, Tailwind CSS 4, Framer Motion, Lucide React, PWA (vite-plugin-pwa) |
| Face analysis | Google MediaPipe Face Landmarker (478 landmarks, runs in the browser) |
| Backend | Supabase Auth, PostgreSQL + RLS, Storage, Edge Functions (Deno) |
| AI | Pluggable provider layer: Google Gemini image editing (default) or Replicate (FLUX Kontext) |
| Hosting | Vercel (frontend) + Supabase (backend) |

---

## Architecture

```
Browser (React PWA)
 ├─ MediaPipe Face Landmarker ── on-device face shape estimate (photo never uploaded for scanning)
 ├─ Compatibility engine ─────── src/lib/compatibility.ts (explainable 0–100 scores)
 ├─ Watermark ────────────────── src/lib/watermark.ts (applied on export only)
 └─ Supabase JS ── Auth · Postgres (RLS) · Storage (signed URLs)
                    │
                    └─ Edge Function  supabase/functions/hair-transform
                         ├─ verifies JWT, consent, per-user/global limits
                         ├─ builds identity-preserving prompt server-side from the catalogue
                         ├─ providers/gemini.ts | providers/replicate.ts  (API keys = Supabase secrets)
                         └─ stores result in private bucket, logs usage in `generations`
```

**Adding another AI provider:** create `supabase/functions/_shared/providers/<name>.ts` implementing `ImageEditProvider` (`types.ts`), register it in `providers/index.ts`, and set `AI_PROVIDER=<name>`. No frontend change is needed.

### Project structure

```
src/
  components/   UI kit, CameraView, CompareSlider, StyleArt, Consent, Guards…
  context/      Auth, AppData (catalogue, favourites, scan, settings), Toasts
  layouts/      PublicLayout, AppLayout (sidebar + mobile tab bar)
  lib/          supabase, api, faceAnalysis, compatibility, watermark, image, types
  pages/        Landing, Auth, Onboarding, Dashboard, Scanner, Catalog, StyleDetail,
                Studio (style + colour), Recommendations, History, Favourites, Settings
  pages/admin/  Overview, Users, Hairstyles, Categories, Reports, Settings
scripts/        catalog-source.mjs (catalogue source of truth) → generate-seed.mjs
supabase/
  migrations/   schema + RLS + storage + admin RPCs, catalogue seed
  functions/    hair-transform edge function + provider modules
```

---

## Setup

### 1. Supabase project
1. Create a Supabase project (free tier) named e.g. **hairvision**.
2. Apply the migrations **in order** — either:
   - CLI: `npx supabase link --project-ref <ref>` then `npx supabase db push`, or
   - Dashboard → SQL Editor: paste and run `supabase/migrations/20261202000100_init_schema.sql`, then `20261202000200_seed_catalog.sql`.
   Both files are idempotent (safe to re-run).
3. Auth → URL Configuration: set **Site URL** to your Vercel URL and add `https://<your-app>.vercel.app/**` to Redirect URLs.
4. Deploy the edge function:
   ```bash
   npx supabase functions deploy hair-transform --no-verify-jwt
   ```
   (The function verifies the user's JWT itself so it can return friendly errors.)
5. Make yourself an administrator (SQL Editor, after signing up in the app):
   ```sql
   insert into public.user_roles (user_id, role)
   select id, 'admin' from auth.users where email = 'YOUR_EMAIL' on conflict do nothing;
   ```

### 2. AI provider configuration (server-side secrets only)
```bash
# Google Gemini (default)
npx supabase secrets set AI_PROVIDER=gemini GEMINI_API_KEY=your-key
# optional: GEMINI_MODEL=gemini-2.5-flash-image

# or Replicate
npx supabase secrets set AI_PROVIDER=replicate REPLICATE_API_TOKEN=r8_xxx
# optional: REPLICATE_MODEL=black-forest-labs/flux-kontext-pro
```
Until a key is set, the studio shows a clear "not configured" message. It never shows fake results.

### 3. Vercel
Import the GitHub repo → Framework **Vite** (auto-detected) → add environment variables:

| Variable | Where to find it | Secret? |
|---|---|---|
| `VITE_SUPABASE_URL` | Supabase → Settings → API → Project URL | No (public) |
| `VITE_SUPABASE_ANON_KEY` | Supabase → Settings → API → anon public key | No (public, protected by RLS) |

`vercel.json` handles SPA rewrites and security headers.

### 4. Local development
```bash
npm install
cp .env.example .env.local   # fill in the two VITE_ values
npm run dev
```
Edit the catalogue in `scripts/catalog-source.mjs`, then run `npm run seed:sql` to regenerate the seed migration and the offline fallback JSON. In production, admins manage styles in the dashboard.

---

## Free AI option: Cloudflare Workers AI

Set `AI_PROVIDER=cloudflare`, `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` (a token made from the **Workers AI** template) as Supabase secrets. It uses FLUX.2 [klein] for both try-ons and catalogue photos. The free Workers plan includes 10,000 neurons a day (about 90 images, reset at 00:00 UTC) with no card. Quality is good but likeness is less exact than Gemini, because the model sees a 508px copy of the photo.

## AI catalogue photos

Admin → Hairstyles → **AI photos** walks through the catalogue one style at a time: the `hair-transform` function (action `preview`, admins only, no credits charged) asks the AI provider for a 4:5 studio portrait of a fictional model wearing the style, the browser compresses it to WebP (~80 KB) and stores it in the public `hairstyle-images` bucket. Keep the page open while it runs; *Stop* and *Continue* are safe. Single styles can be redone from the hairstyle editor (**AI photo** button).

## Credits & payments (Paystack)

Users buy credit packs through Paystack. Each AI generation uses 1 credit, and a failed generation is refunded automatically. New users get 2 free credits, and admins generate free. Default packs are 10 for ₦800, 30 for ₦2,300 and 100 for ₦7,800. They're priced at the AI cost plus 25%, with Paystack's fee added on top. Edit them in **Admin → Settings**, which shows the profit per pack.

Setup:
1. Run `supabase/migrations/20261202000500_credits_billing.sql` (already included in `supabase/setup.sql`).
2. Paystack dashboard: verify your business, add your bank account for settlements, and copy the **Secret key**.
3. Supabase secret: `npx supabase secrets set PAYSTACK_SECRET_KEY=sk_test_xxx` (switch to `sk_live_` when ready).
4. Paystack webhook URL: `https://<project-ref>.supabase.co/functions/v1/paystack-webhook`
5. Deploy: `npx supabase functions deploy payments paystack-webhook hair-transform --no-verify-jwt`

Security: balances can only change through a server-side function, never directly by users. Paystack payments are re-verified server-to-server, checked against the expected amount, and credited only once. Webhooks are verified with HMAC-SHA512.

## Cost: are any paid services required?

| Service | Free? |
|---|---|
| Vercel, GitHub, Supabase (Auth, DB, Storage, Edge Functions), MediaPipe | Free tiers are enough |
| **AI image editing** | **Usually paid.** Google's docs list no free API quota for Gemini image models (some third parties say otherwise). Typical cost is about $0.04 per image on either Gemini or Replicate. Check current pricing before launch. Generation limits (admin → Settings) cap spend. |

No other paid dependencies are used.

---

## Privacy & security
- Face landmarks are computed in the browser. Only measurements and the estimated shape are stored, in `face_scans`.
- Explicit consent (`profiles.face_consent`) is required before any photo is processed. Users can withdraw it in Settings.
- Originals are stored **only** if the user turns on "Keep originals".
- All user buckets are private, with paths prefixed by the user ID and enforced by storage policies. Results are served through 1-hour signed URLs.
- Every table has RLS. Roles live in `user_roles`, which users cannot write to. Admin RPCs check `is_admin()`. Users can't tamper with generation records (guard trigger).
- AI keys exist only as Supabase secrets. Prompts are built server-side from catalogue data, and custom colours are validated as hex.
- Uploads are re-encoded client-side, which strips EXIF and GPS data.
- Users can delete individual results (file plus row) or wipe all their data from Settings.

---

## Phase report

| Phase | Implemented | Needs configuration | How to test |
|---|---|---|---|
| 1. Frontend architecture | Landing, layouts, responsive nav (sidebar / bottom tabs), dark/light theme, design system, PWA | — | `npm run dev`, resize to phone width, toggle theme |
| 2. Auth, DB, profiles | Email/password sign-up, sign-in and reset; onboarding (gender optional, "Show me everything" default); profiles; RLS | Supabase env vars, migrations, Auth URLs | Sign up → onboarding → dashboard |
| 3. Camera & scanning | Front camera with live lighting, distance, centring, tilt and yaw guidance; 3-second timer; upload; MediaPipe face-shape estimate with visual report | — (MediaPipe loads from CDN) | `/app/scan`. Tested headless with a real portrait |
| 4. Catalogues | 131 styles in 14 categories (44 men's, 77 women's, 10 unisex locs), DB-driven, search and filters | Run seed migration | `/app/styles` |
| 5. AI transformation | Edge function, Gemini + Replicate providers, consent, limits, usage tracking, progress, retry, errors | **AI key secret** + function deploy | Studio → choose style → Generate |
| 6. Recommendations, comparison, downloads | Explainable 0–100 face and suitability scores, alternatives, drag slider, side-by-side, full-screen, download | — | Style detail page, `/app/recommendations`, Studio result |
| 7. Watermark & history | Canvas D³ watermark on export (admin-configurable), history with delete, favourites with collections | — | Download a result; `/app/history` |
| 8. Admin | Overview analytics, users and roles, hairstyles CRUD with image upload, featured/hidden, categories, reports, limits, watermark editor with live preview, provider status | Grant first admin via SQL | `/admin` |
| 9. Test & deploy | Type-check and build pass; migrations applied twice to Postgres (idempotent); RLS tested as user A, user B and admin; headless UI screenshots | Vercel + Supabase deploy | See setup |

### Known limitations / next steps
- Hairstyle cards use labelled silhouette **illustrations** until a photo is added. Admins can upload one, or press **Admin → Hairstyles → AI photos** to create realistic studio photos of fictional models for every style in one go (≈ $0.04 each, about $5 for the full catalogue). AI photos are labelled “AI sample model” on the style page.
- Face-shape thresholds are heuristics calibrated on limited samples. Results are always labelled as estimates.
- Future: real-time AR overlays, beard simulator, hairline preview, community gallery, subscriptions. The provider and catalogue structures are designed to accommodate these.
