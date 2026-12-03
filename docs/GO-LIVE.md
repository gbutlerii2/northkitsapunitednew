# Go-live checklist: test site (Netlify) to production (Cloudflare)

Production is a Cloudflare Worker that builds from the **`live`** branch of this repo (`gbutlerii2/northkitsapunitednew`). The Netlify test site builds from **`main`**. How the two hosts differ is in `docs/HOSTING.md`.

The old site keeps running from its own Cloudflare Pages project (built from `nku-rotaryknk/nku-web`) until step 5. Nothing before step 5 changes what visitors see on www.northkitsapunited.com.

## 1. Prepare the test site (Netlify)

- [ ] Netlify → northkitsapunitednew → Environment variables → add **`TRANSFER_TOKEN`**: 32+ random characters, marked secret. Keep the value: Cloudflare needs exactly the same one. Redeploy.
- [ ] **Everyone who edits the site logs in once on the test site.** This updates their password to the format Cloudflare can check. Accounts that skip this have to be added again on production.
- [ ] Note the Netlify value of **`SESSION_SECRET`**. Using the same value on Cloudflare keeps the saved Gmail App Password (Forms & emails → Sending account) working after the copy.

## 2. Create the `live` branch

- [ ] Create `live` from `main` once this checklist is merged. From then on, a PR from `main` to `live` is how changes reach production.

## 3. Set up Cloudflare (nku@rotaryknk.org's account)

- [ ] **R2** → turn it on (Cloudflare may ask for a payment card; the site fits in the free tier) → Create bucket → `nku-site-data`.
- [ ] **Workers & Pages → Create → Import a repository** → connect GitHub. Install Cloudflare's GitHub app on the **`gbutlerii2`** account with access to `northkitsapunitednew`, then pick that repo.
  - Worker name: **`nku-web`** (must match `wrangler.jsonc`)
  - Production branch: **`live`**
  - Build command: `npm run build`
  - Deploy command: `npx wrangler deploy`
  - Build variable: `NODE_VERSION` = `22`
  - Preview builds for other branches: **off** (`main` is tested on Netlify)
  - The build detects Cloudflare by itself (it uses the R2 bucket, Cloudflare's email sender and page titles without " - New").
- [ ] Worker → Settings → **Variables and Secrets** (type Secret):
  - `ADMIN_EMAIL`: the first admin's email
  - `ADMIN_PASSWORD_HASH`: a new hash from `npm run hash-password` (hashes made before Nov 18, 2026 won't work on Cloudflare)
  - `SESSION_SECRET`: the same value as on Netlify (see step 1)
  - `TRANSFER_TOKEN`: the same value as on Netlify
  - Optional, only if the sending account isn't copied over: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`
- [ ] Retry the deploy once the secrets are in. Then open the Worker's `*.workers.dev` address and check that the site loads.
- [ ] **NKU Tracker:** to test the forms on the `workers.dev` address, add it to `API_ALLOWED_ORIGINS` on the nku-tracker Netlify project (comma-separated, for example `https://nku-web.example.workers.dev`). www.northkitsapunited.com is already allowed.

## 4. Copy the content and test production

- [ ] On the `workers.dev` address, log in at `/admin-panel` with `ADMIN_EMAIL`, then go to **Copy content**. Leave "Copy from" as `https://northkitsapunitednew.netlify.app` and click **Copy everything into this site**. This copies page edits and their history, News posts, images, accounts, form email settings, the sending account and recent form submissions. It only reads from Netlify.
- [ ] Read any warnings it shows (usually an account that didn't log in during step 1).
- [ ] Check these:
  - [ ] Home, Donate, Materials (both parts of the feasibility report open), FAQ, Partners
  - [ ] News lists the posts, and images show
  - [ ] Admin: log in as each person, edit a page, save it, then reset it
  - [ ] Forms & emails → send a test email (this checks Gmail from Cloudflare)
  - [ ] Send one real form, and check it reaches the Tracker inbox and the email list
  - [ ] Old addresses redirect, for example `/contact`, `/concept/context` and `/supporters/raydient`

## 5. Go live

Pick a quiet time, and stop admin edits on the test site from here on.

- [ ] If `main` changed since testing, merge it into `live` (PR) and wait for the Cloudflare build.
- [ ] **Final copy:** run Copy content again so the last edits come across.
- [ ] **Domain:** check that northkitsapunited.com is listed under this Cloudflare account's websites (its DNS is on Cloudflare). Then remove `www.northkitsapunited.com` and `northkitsapunited.com` from the old Pages project (Custom domains), and add both to the Worker (Settings → Domains & Routes). If the DNS is still with the old registrar, move the nameservers to Cloudflare first (see docs/nku_plan.md).
- [ ] Check www.northkitsapunited.com: pages, admin login, one form.
- [ ] Ask Google Search Console to re-read `https://www.northkitsapunited.com/sitemap-index.xml` (optional).

## 6. Afterwards

- Keep the old Pages project for a week or two. **To roll back,** move the domain back to it. Its site is untouched.
- Day to day: changes merge to `main` and show on Netlify. When they look right, a PR from `main` to `live` publishes them. Admin content is separate on each site: edit the real content on production. To refresh the test site with production content, run Copy content on the Netlify admin with `https://www.northkitsapunited.com` as the source.
- Remove the `workers.dev` address from the Tracker's `API_ALLOWED_ORIGINS` if you don't need it.
- `nku-rotaryknk/nku-web` is kept as an archive of the old site. Nothing is pushed to it.
