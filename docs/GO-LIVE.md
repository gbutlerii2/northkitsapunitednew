# Go-live checklist: Netlify → Cloudflare stage → Cloudflare production

Everything ends up on one Cloudflare Worker, `nku-web`, built from this repo (`gbutlerii2/northkitsapunitednew`):

| | Branch | Address | Storage (R2) |
|---|---|---|---|
| **Stage** (testing) | `main` | `main-nku-web.<account>.workers.dev` (a Cloudflare Preview) | `nku-site-data-stage` |
| **Production** | `live` | www.northkitsapunited.com (after step 6) | `nku-site-data` |

Day-to-day flow once this is done: Claude opens a PR → Gerry merges it into `main` → stage updates by itself → Gerry checks stage → a PR from `main` to `live` → Gerry merges it → production updates. Pull requests also get their own Preview address (sharing the stage storage).

Netlify is retired at the end (step 7). Until then it keeps running, because its storage holds the current admin content (page edits, News, images, accounts, settings, form submissions) that gets copied over.

The old site keeps running from its own Cloudflare Pages project (built from `nku-rotaryknk/nku-web`) until step 6. Nothing before step 6 changes what visitors see on www.northkitsapunited.com.

## 1. Prepare Netlify for the copy

- [ ] Netlify → northkitsapunitednew → Environment variables → add **`TRANSFER_TOKEN`**: 32+ random characters, marked secret. Keep the value: Cloudflare needs exactly the same one. Redeploy.
- [ ] **Everyone who edits the site logs in once on the Netlify site.** This updates their password to the format Cloudflare can check. Accounts that skip this have to be added again.
- [ ] Note the Netlify value of **`SESSION_SECRET`**. Using the same value on Cloudflare keeps the saved Gmail App Password (Forms & emails → Sending account) working after the copy.

## 2. Set up Cloudflare (nku@rotaryknk.org's account)

- [ ] **R2** → turn it on (Cloudflare may ask for a payment card; the site fits in the free tier). Then create two buckets: `nku-site-data-stage` and `nku-site-data` (Claude can create them once R2 is on).
- [ ] **Workers & Pages → Create → Import a repository** → connect GitHub. Install Cloudflare's GitHub app on the **`gbutlerii2`** account with access to `northkitsapunitednew`, then pick that repo.
  - Worker name: **`nku-web`** (must match `wrangler.jsonc`)
  - Production branch: **`live`** (create it first: Claude makes it from `main`)
  - Build command: `npm run build`
  - Deploy command: `npx wrangler deploy`
  - Build variable: `NODE_VERSION` = `22`
  - **Preview builds: on** (this is the stage site). Preview command: `npx wrangler preview`.
  - The build detects Cloudflare by itself. `wrangler.jsonc` already points Previews at the stage bucket.
- [ ] Secrets, type Secret, **twice**: once for production (Worker → Settings → Variables and Secrets) and once for Previews (Worker → Settings → Previews). Same names both times:
  - `ADMIN_EMAIL`: the first admin's email
  - `ADMIN_PASSWORD_HASH`: a new hash from `npm run hash-password` (hashes made before Nov 18, 2026 won't work on Cloudflare)
  - `SESSION_SECRET`: the Netlify value (step 1)
  - `TRANSFER_TOKEN`: the Netlify value (step 1)
- [ ] Merge something into `main` (or retry the latest build) so stage builds with its secrets, and retry the `live` build. Find the stage address under the Worker's **Previews** (the one for `main`).
- [ ] **NKU Tracker:** add the stage address and the production `nku-web.<account>.workers.dev` address to `API_ALLOWED_ORIGINS` on the nku-tracker Netlify project (comma-separated). www.northkitsapunited.com is already allowed.

## 3. Copy Netlify into stage

- [ ] On the stage address, log in at `/admin-panel` with `ADMIN_EMAIL`, go to **Copy content**, leave "Copy from" as `https://northkitsapunitednew.netlify.app`, and click **Copy everything into this site**. It copies page edits and their history, News posts, images, accounts, form email settings, the sending account and recent form submissions. It only reads from Netlify.
- [ ] Read any warnings it shows (usually an account that didn't log in during step 1).

## 4. Test on stage

- [ ] Home, Donate, Materials (both parts of the feasibility report open), FAQ, Partners
- [ ] News lists the posts, and images show
- [ ] Admin: log in as each person, edit a page, save it, then reset it
- [ ] Forms & emails → send a test email (this checks Gmail from Cloudflare)
- [ ] Send one real form, and check it reaches the Tracker inbox and the email list
- [ ] Old addresses redirect, for example `/contact`, `/concept/context` and `/supporters/raydient`
- [ ] Give testers the stage address instead of the Netlify one. From here on, no more admin edits on Netlify.

## 5. Promote to production (on the workers.dev address)

- [ ] PR from `main` to `live`; Gerry merges it. The production Worker builds.
- [ ] On the production `nku-web.<account>.workers.dev` address, log in, go to **Copy content**, set "Copy from" to the stage address, and copy everything.
- [ ] Quick check: pages, admin login, one form.

## 6. Move the domain (only on Gerry's go-ahead)

- [ ] Check that northkitsapunited.com is listed under this Cloudflare account's websites (its DNS is on Cloudflare). If it is still with the old registrar, move the nameservers to Cloudflare first (see docs/nku_plan.md).
- [ ] Old Pages project → Custom domains → remove `www.northkitsapunited.com` and `northkitsapunited.com`. Worker → Settings → Domains & Routes → add both.
- [ ] Check www.northkitsapunited.com: pages, admin login, one form.
- [ ] Optional: ask Google Search Console to re-read `https://www.northkitsapunited.com/sitemap-index.xml`.

## 7. Retire Netlify

- [ ] After production has run for a week or two without problems, Gerry deletes (or disconnects) the Netlify site `northkitsapunitednew`. Its content was copied in step 3.
- [ ] Claude removes the Netlify code: `@astrojs/netlify`, `netlify.toml`, `src/lib/platform/netlify.ts`, nodemailer, and the Netlify parts of the docs. Local development then runs with `wrangler dev`.
- [ ] Remove the Netlify and production `workers.dev` addresses from the Tracker's `API_ALLOWED_ORIGINS` if no longer needed. (The NKU Tracker itself is a separate app and stays where it is.)

## Afterwards

- **Rolling back:** keep the old Pages project for a week or two. To roll back, move the domain back to it.
- **Real content is edited on production.** Stage has its own copy for testing. To refresh stage with production's content, run Copy content on the stage admin with `https://www.northkitsapunited.com` as the source.
- `nku-rotaryknk/nku-web` is kept as an archive of the old site. Nothing is pushed to it.
