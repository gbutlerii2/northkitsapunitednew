# Hosting: Cloudflare stage and production (Netlify until go-live)

Until go-live the same code also runs on Netlify, the old test site. After go-live only Cloudflare is used (stage and production, see below), and the Netlify column can be dropped:

| | Netlify (old test site) | Cloudflare (stage and production) |
|---|---|---|
| Repo and branch | `nku-rotaryknk/northkitsapunitednew` (was `gbutlerii2/…`), branch `main` | same repo: `main` → stage, `live` → production |
| Host | Netlify, project `northkitsapunitednew` | Cloudflare **Workers** (not Pages), Worker `nku-web` |
| Admin data | Netlify Blobs (`nku-content`, `nku-media`, `nku-users`) | R2 bucket bound as `NKU_DATA` (one folder per store): `nku-site-data` (production), `nku-site-data-stage` (stage) |
| Email | nodemailer | built-in SMTP client over Cloudflare sockets (`src/lib/platform/cloudflare.ts`) |
| Page cache | Netlify CDN, purged on every admin save | none (each page is rendered by the Worker; R2 is strongly consistent) |

## How the build picks the host

`astro.config.mjs` reads `NKU_HOST`:

- not set: `netlify`, unless the build runs in Cloudflare's build system (`WORKERS_CI` or `CF_PAGES` is set), then `cloudflare`.
- `NKU_HOST=cloudflare npm run build` forces a Cloudflare build anywhere.

The import `nku:platform` is pointed at `src/lib/platform/netlify.ts` or `src/lib/platform/cloudflare.ts`. Those two files hold everything host-specific: storage, cache purge, SMTP sending and the visitor's IP header. Everything else is shared. `wrangler.jsonc` is only used by Cloudflare; Netlify ignores it.

## Limits to keep in mind on Cloudflare

- **25 MB per file** in `public/`. A bigger file makes the Cloudflare deploy fail. (The Dec 2023 feasibility report is published as `feasibility-report-part-1.pdf` and `-part-2.pdf` for this reason; the old single-file address redirects to part 1.)
- **Passwords:** Cloudflare allows at most 100,000 PBKDF2 rounds, so `npm run hash-password` and the admin now use 100,000. Accounts saved earlier with 210,000 rounds still log in on Netlify and are re-saved at 100,000 on that login. A hash made with the old script won't work on Cloudflare: make a new one.
- Netlify-only headers (`Netlify-CDN-Cache-Control`, `Netlify-Vary`, `Netlify-Cache-Tag`) are ignored on Cloudflare. Security headers are added in `src/middleware.ts` so pages get them on both hosts.

## Publishing: stage (`main`) then production (`live`)

Everything runs on one Cloudflare Worker, `nku-web`, built from this repo, `nku-rotaryknk/northkitsapunitednew` (moved from `gbutlerii2` at go-live, step 0 of `docs/GO-LIVE.md`):

- **Stage:** every merge to **`main`** updates the stage site, a Cloudflare *Preview* of the Worker at `main-nku-web.<account>.workers.dev`. Pull-request branches get their own Preview addresses too. Previews use the R2 bucket `nku-site-data-stage` (the `previews` block in `wrangler.jsonc`), so testing never touches the live site's content. Preview secrets are set separately (Worker → Settings → Previews).
- **Production:** Cloudflare's production branch is **`live`**. Nothing reaches the public site until `main` is merged into `live` (a PR from `main` to `live`, merged by Gerry).

Never commit straight to `live`. Netlify was the test site until go-live and is retired afterwards (see `docs/GO-LIVE.md`, step 7). `wrangler.jsonc` sets `global_fetch_strictly_public` so Copy content can read one address of this Worker from another (stage → production).

The old site's Cloudflare Pages project builds from a different repo, `nku-rotaryknk/nku-web` (a fork of the previous developer's repo). Nothing here changes it; it is deleted after the domain moves.

## Setting up production on Cloudflare (at go-live)

The full step-by-step list, including copying the content and moving the domain, is in `docs/GO-LIVE.md`. Summary, all in nku@rotaryknk.org's Cloudflare account:

1. **R2:** turn on R2, then create the buckets `nku-site-data` (production) and `nku-site-data-stage` (stage).
2. **Worker from GitHub:** Workers & Pages → Create → Import a repository → `nku-rotaryknk/northkitsapunitednew` (Cloudflare's GitHub app is already on that organization for the old Pages project; an owner may need to give it access to this repo).
   - Worker name: `nku-web` (must match `wrangler.jsonc`)
   - Production branch: `live`
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
   - Build variable: `NODE_VERSION` = `22`
   - Preview builds: on (this is the stage site; Preview command `npx wrangler preview`)
   The old Pages project `nku-web` can't run this version (the Astro Cloudflare adapter now targets Workers). Keep it until the Worker works, then move the custom domain.
3. **Secrets** (type *Secret*), for production (Worker → Settings → Variables and Secrets) and again for Previews (Worker → Settings → Previews):
   - `ADMIN_EMAIL`
   - `ADMIN_PASSWORD_HASH` (a new one from `npm run hash-password`)
   - `SESSION_SECRET` (32+ random characters; use the Netlify value if form-email passwords saved in the admin should keep working)
   - `TRANSFER_TOKEN` (same value as on Netlify; turns on Admin → Copy content)
   - Email, only if not set in the admin panel: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` (or `RESEND_API_KEY` + `MAIL_FROM`)
4. **Domain:** Worker → Settings → Domains & Routes → add `www.northkitsapunited.com` and `northkitsapunited.com`, after removing them from the old Pages project.
5. **Content:** page edits, News posts, images, accounts and settings made on the test site live in Netlify Blobs. Copy them with **Admin → Copy content** on the Cloudflare site (needs the same `TRANSFER_TOKEN` on both sites). It reads `GET /api/transfer` on the other site, in batches, with big images in 4 MB parts.

## Trying the Cloudflare build locally

```bash
NKU_HOST=cloudflare npm run build
npx wrangler dev          # http://localhost:8787, with a local R2 bucket
```

Put test secrets in `.dev.vars` (ignored by git), same names as above.
