# Hosting: Netlify (test) and Cloudflare (production)

The same code runs on two hosts:

| | Test site | Production |
|---|---|---|
| Repo and branch | `gbutlerii2/northkitsapunitednew`, branch `main` | same repo, branch `live` |
| Host | Netlify, project `northkitsapunitednew` | Cloudflare **Workers** (not Pages), Worker `nku-web` |
| Admin data | Netlify Blobs (`nku-content`, `nku-media`, `nku-users`) | R2 bucket `nku-site-data`, bound as `NKU_DATA` (one folder per store) |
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

## Publishing: `main` is test, `live` is production

Both hosts build from this repo:

- Every merge to **`main`** deploys to the Netlify test site.
- Cloudflare's production branch is **`live`**. Nothing reaches the public site until `main` is merged into `live` (a PR from `main` to `live`, merged by Gerry).

Fixes go into `main` first and are checked on Netlify. Never commit straight to `live`.

The old site's repo, `nku-rotaryknk/nku-web`, and its Cloudflare Pages project are no longer used once the domain moves. Nothing is pushed to that repo.

### Later, optional: testing on Cloudflare instead of Netlify

Cloudflare *Previews* give every non-`live` branch (including `main`) its own test address on the same Worker. Before turning on Preview builds, add a `previews` block to `wrangler.jsonc` that binds `NKU_DATA` to a separate bucket (for example `nku-site-data-test`), and give Previews their own secrets. Without that, a Preview uses the production bucket, and admin edits on the test address would change the live site. Netlify stays the test site until this is done.

## Setting up production on Cloudflare (at go-live)

The full step-by-step list, including copying the content and moving the domain, is in `docs/GO-LIVE.md`. Summary, all in nku@rotaryknk.org's Cloudflare account:

1. **R2:** turn on R2, then create the bucket `nku-site-data`.
2. **Worker from GitHub:** Workers & Pages → Create → Import a repository → `gbutlerii2/northkitsapunitednew` (install Cloudflare's GitHub app on the `gbutlerii2` account first, with access to this repo).
   - Worker name: `nku-web` (must match `wrangler.jsonc`)
   - Production branch: `live`
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
   - Build variable: `NODE_VERSION` = `22`
   - Preview builds (other branches): off. `main` is tested on Netlify instead.
   The old Pages project `nku-web` can't run this version (the Astro Cloudflare adapter now targets Workers). Keep it until the Worker works, then move the custom domain.
3. **Secrets** (Worker → Settings → Variables and Secrets, type *Secret*):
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
