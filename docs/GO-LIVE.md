# Go-live checklist: Netlify → Cloudflare stage → Cloudflare production

Everything ends up on one Cloudflare Worker, `nku-web`, built from this repo, **`gbutlerii2/northkitsapunitednew`** (Gerry's choice, Dec 22: launch from here, and move the repo to NKU's GitHub organization later if wanted, see "Afterwards"). The old `nku-rotaryknk/nku-web` is a fork of another account's repo and is not used for the new site.

| | Branch | Address | Storage (R2) |
|---|---|---|---|
| **Stage** (testing) | `main` | `main-nku-web.nku-e90.workers.dev` (a Cloudflare Preview) | `nku-site-data-stage` |
| **Production** | `live` | www.northkitsapunited.com (after step 6) | `nku-site-data` |

Day-to-day flow once this is done: Claude opens a PR → Gerry merges it into `main` → stage updates by itself → Gerry checks stage → a PR from `main` to `live` → Gerry merges it → production updates. Pull requests also get their own Preview address (sharing the stage storage).

Netlify is retired at the end (step 7). Until then it keeps running, because its storage holds the current admin content (page edits, News, images, accounts, settings, form submissions) that gets copied over.

The old site keeps running from its own Cloudflare Pages project (`nku-web.pages.dev`, built from `nku-rotaryknk/nku-web`) until step 6. Nothing here touches that repo or project, so nothing before step 6 changes what visitors see on www.northkitsapunited.com.

## 0. Create the `live` branch

- [ ] **Claude:** create `live` from `main` (done Dec 22, 2026).

## 1. Prepare Netlify for the copy

- [ ] Netlify → northkitsapunitednew → Environment variables → add **`TRANSFER_TOKEN`**: 32+ random characters, marked secret. Keep the value: Cloudflare needs exactly the same one. Redeploy.
- [ ] **Everyone who edits the site logs in once on the Netlify site.** This updates their password to the format Cloudflare can check. Accounts that skip this have to be added again.
- [ ] Note the Netlify value of **`SESSION_SECRET`**. Using the same value on Cloudflare keeps the saved Gmail App Password (Forms & emails → Sending account) working after the copy.

## 2. Set up Cloudflare (nku@rotaryknk.org's account)

- [ ] **R2** → turn it on (Cloudflare may ask for a payment card; the site fits in the free tier). Then create two buckets: `nku-site-data-stage` and `nku-site-data` (Claude can create them once R2 is on).
- [ ] **Workers & Pages → Create → Import a repository** → connect GitHub. Pick `gbutlerii2/northkitsapunitednew`. Cloudflare's GitHub app is on the `nku-rotaryknk` organization for the old Pages project, but not yet on Gerry's account: when Cloudflare asks, install it on **`gbutlerii2`** with access to this repo.
  - Worker name: **`nku-web`** (must match `wrangler.jsonc`)
  - Production branch: **`live`** (made in step 0)
  - Build command: `npm run build`
  - Deploy command: `npx wrangler deploy`
  - Build variable: `NODE_VERSION` = `22`
  - **Preview builds: on** (this is the stage site). Preview command: `npx wrangler preview`.
  - The build detects Cloudflare by itself. `wrangler.jsonc` already points Previews at the stage bucket.
- [ ] Secrets, type Secret, **twice**, both under Worker → Settings → **Variables and secrets**: once with the **Production** toggle and once with the **Previews Base** toggle (secrets aren't imported from production; type them again). Same names both times:
  - `ADMIN_EMAIL`: the first admin's email
  - `ADMIN_PASSWORD_HASH`: a new hash from `npm run hash-password` (hashes made before Nov 18, 2026 won't work on Cloudflare)
  - `SESSION_SECRET`: the Netlify value (step 1)
  - `TRANSFER_TOKEN`: the Netlify value (step 1)
- [ ] Previews Base secrets reach only Previews created **after** they're saved. If the `main` Preview already exists (it does once any `main` build has run), delete it under the Worker's **Previews** and retry the latest `main` build, so it's made again with the secrets. Its content is safe: it lives in the `nku-site-data-stage` bucket, not in the Preview. (Or set them on the existing Preview: `npx wrangler preview secret put NAME --name main`.) Retry the `live` build too. The stage address is the `main` Preview's.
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

- The domain's DNS is already managed in this Cloudflare account (confirmed by Gerry, Dec 22, 2026), so no nameserver move is needed.
- [ ] Old Pages project → Custom domains → remove `www.northkitsapunited.com` and `northkitsapunited.com`. Worker → Settings → Domains & Routes → add both.
- [ ] Check www.northkitsapunited.com: pages, admin login, one form.
- [ ] Optional: ask Google Search Console to re-read `https://www.northkitsapunited.com/sitemap-index.xml`.

## 7. Retire Netlify

- [ ] After production has run for a week or two without problems, Gerry deletes (or disconnects) the Netlify site `northkitsapunitednew`, and deletes the old Pages project. `nku-rotaryknk/nku-web` can then be archived. Its content was copied in step 3.
- [ ] Claude removes the Netlify code: `@astrojs/netlify`, `netlify.toml`, `src/lib/platform/netlify.ts`, nodemailer, and the Netlify parts of the docs. Local development then runs with `wrangler dev`.
- [ ] Remove the Netlify and production `workers.dev` addresses from the Tracker's `API_ALLOWED_ORIGINS` if no longer needed. (The NKU Tracker itself is a separate app and stays where it is.)

## Afterwards

- **Rolling back:** keep the old Pages project for a week or two. To roll back, move the domain back to it.
- **Real content is edited on production.** Stage has its own copy for testing. To refresh stage with production's content, run Copy content on the stage admin with `https://www.northkitsapunited.com` as the source.
- The old site's code stays in `nku-rotaryknk/nku-web`. Once the old Pages project is deleted, nothing builds from it.
- **Optional, once the site is settled: move the repo to NKU.** GitHub → this repo → Settings → Transfer ownership → `nku-rotaryknk` (an organization owner may need to accept). History, branches and PRs move, and the old address redirects. Afterwards: install the Claude GitHub App on `nku-rotaryknk`, check the Worker still builds (Worker → Settings → Builds; reconnect the repo if not, which doesn't take the site down), and update the repo name in these docs.
