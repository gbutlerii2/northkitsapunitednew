# Go-live checklist: Netlify → Cloudflare stage → Cloudflare production

Everything ends up on one Cloudflare Worker, `nku-web`, built from NKU's own repo, **`nku-rotaryknk/nku-web`** (Gerry's choice, Dec 22: the organization owns it, not a person). This code is written in `gbutlerii2/northkitsapunitednew` until step 0 and moved into `nku-web` there; after that all work happens in `nku-web`:

| | Branch | Address | Storage (R2) |
|---|---|---|---|
| **Stage** (testing) | `stage` | `stage-nku-web.<account>.workers.dev` (a Cloudflare Preview) | `nku-site-data-stage` |
| **Production** | `live` | www.northkitsapunited.com (after step 6) | `nku-site-data` |

Day-to-day flow once this is done: Claude opens a PR → Gerry merges it into `stage` → stage updates by itself → Gerry checks stage → a PR from `stage` to `live` → Gerry merges it → production updates. Pull requests also get their own Preview address (sharing the stage storage).

Netlify is retired at the end (step 7). Until then it keeps running, because its storage holds the current admin content (page edits, News, images, accounts, settings, form submissions) that gets copied over.

The old site keeps running from its own Cloudflare Pages project (`nku-web.pages.dev`), which builds from `nku-web`'s `main`. **`main` is left alone**: the new site lives on the `stage` and `live` branches, so the live site can't change by accident. Nothing before step 6 changes what visitors see on www.northkitsapunited.com. `main` is only brought up to date after the old Pages project is gone (step 7).

## 0. Move the code into `nku-rotaryknk/nku-web`

- [ ] **Access (Gerry):** give Claude push access to `nku-rotaryknk/nku-web`: install the Claude GitHub App on the `nku-rotaryknk` organization with access to `nku-web` (an organization owner may have to approve it), and add the repo to the project.
- [ ] **Turn off the old Pages project's preview builds (Gerry):** Cloudflare → Workers & Pages → the Pages project `nku-web` → Settings → Builds → Branch control → preview deployments: **None**. Otherwise Pages also tries to build `stage` and `live` with its old settings (harmless to the live site, but it makes confusing `stage.nku-web.pages.dev` copies). Production builds from `main` can stay on.
- [ ] **Claude:** tag `nku-web`'s current `main` as `pre-new-site` (the old site, always restorable). If a `stage` branch already exists there, tag it `old-stage` first. Then push the new site to `stage`: it starts from `nku-web`'s `main` and has this repo's `main` merged in, so both histories are kept and its files match the new site exactly.
- [ ] **Claude:** create `live` from `stage`.
- [ ] From here on, PRs go to `nku-web`. `northkitsapunitednew` is archived (read-only) once Netlify is retired.


## 1. Prepare Netlify for the copy

- [ ] Netlify → northkitsapunitednew → Environment variables → add **`TRANSFER_TOKEN`**: 32+ random characters, marked secret. Keep the value: Cloudflare needs exactly the same one. Redeploy.
- [ ] **Everyone who edits the site logs in once on the Netlify site.** This updates their password to the format Cloudflare can check. Accounts that skip this have to be added again.
- [ ] Note the Netlify value of **`SESSION_SECRET`**. Using the same value on Cloudflare keeps the saved Gmail App Password (Forms & emails → Sending account) working after the copy.

## 2. Set up Cloudflare (nku@rotaryknk.org's account)

- [ ] **R2** → turn it on (Cloudflare may ask for a payment card; the site fits in the free tier). Then create two buckets: `nku-site-data-stage` and `nku-site-data` (Claude can create them once R2 is on).
- [ ] **Workers & Pages → Create → Import a repository** → connect GitHub. Pick `nku-rotaryknk/nku-web`. Cloudflare's GitHub app is already on the `nku-rotaryknk` organization (the old Pages project uses it); if the repo isn't listed, an organization owner adds it to the app's repository access.
  - Worker name: **`nku-web`** (must match `wrangler.jsonc`)
  - Production branch: **`live`** (made in step 0)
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
- [ ] Push to `stage` (or retry its latest build) so stage builds with its secrets, and retry the `live` build. Find the stage address under the Worker's **Previews** (the one for `stage`).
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

- [ ] PR from `stage` to `live`; Gerry merges it. The production Worker builds.
- [ ] On the production `nku-web.<account>.workers.dev` address, log in, go to **Copy content**, set "Copy from" to the stage address, and copy everything.
- [ ] Quick check: pages, admin login, one form.

## 6. Move the domain (only on Gerry's go-ahead)

- The domain's DNS is already managed in this Cloudflare account (confirmed by Gerry, Dec 22, 2026), so no nameserver move is needed.
- [ ] Old Pages project → Custom domains → remove `www.northkitsapunited.com` and `northkitsapunited.com`. Worker → Settings → Domains & Routes → add both.
- [ ] Check www.northkitsapunited.com: pages, admin login, one form.
- [ ] Optional: ask Google Search Console to re-read `https://www.northkitsapunited.com/sitemap-index.xml`.

## 7. Retire Netlify

- [ ] After production has run for a week or two without problems, Gerry deletes (or disconnects) the Netlify site `northkitsapunitednew`, deletes the old Pages project, and archives the GitHub repo `gbutlerii2/northkitsapunitednew`. Its content was copied in step 3.
- [ ] With the old Pages project gone, Claude brings `nku-web`'s `main` up to date with `live` (a PR), so the repo's front page shows the current site.
- [ ] Claude removes the Netlify code: `@astrojs/netlify`, `netlify.toml`, `src/lib/platform/netlify.ts`, nodemailer, and the Netlify parts of the docs. Local development then runs with `wrangler dev`.
- [ ] Remove the Netlify and production `workers.dev` addresses from the Tracker's `API_ALLOWED_ORIGINS` if no longer needed. (The NKU Tracker itself is a separate app and stays where it is.)

## Afterwards

- **Rolling back:** keep the old Pages project for a week or two. To roll back, move the domain back to it.
- **Real content is edited on production.** Stage has its own copy for testing. To refresh stage with production's content, run Copy content on the stage admin with `https://www.northkitsapunited.com` as the source.
- The old site's code stays in `nku-web`'s history under the tag `pre-new-site`. Once the old Pages project is deleted, nothing builds from it.
