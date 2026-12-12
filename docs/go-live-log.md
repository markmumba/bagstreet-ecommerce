# Go-live log

What has been done to put Bagstreet on the internet, and what is left. The how-to for each step is in
[deployment.md](deployment.md); this file records what was actually done and when. The repository is
public, so server addresses, ports and keys are deliberately left out.

**Status on 11 Dec 2026:** the shop is live at bagstreetke.com and has taken a real Paystack payment.
It is not announced yet: the catalogue, policies and the items under [Remaining](#remaining) come first.

---

## Done

### Server (DigitalOcean)
- Droplet: 1 vCPU / 2 GB, Ubuntu 24.04, Frankfurt (FRA1), with monitoring and weekly droplet backups.
- 10 GB block-storage volume mounted at `/mnt/bagstreet` for Postgres data and local backups. It
  survives rebuilding or resizing the droplet.
- 2 GB swap.

### Hardening
- A `deploy` user with sudo does all the work. Root's SSH key was copied to it, then **root login was
  turned off**.
- **SSH keys only**: password login is off.
- SSH moved off port 22 to a non-standard port. Port 22 is a trap: anything that knocks on it is banned.
- **ufw firewall**: only HTTP (80), HTTPS (443 TCP and UDP, for HTTP/3) and the SSH port are open.
- **fail2ban** with two jails: `sshd` (failed logins) and `ssh-trap` (port 22).
- Only Caddy publishes ports. Postgres and the API are reachable only on Docker's internal network,
  which matters because Docker-published ports bypass ufw.

### Docker and code
- Docker and the Compose plugin installed.
- Repository cloned to `~/bagstreet`. The server is logged in to GitHub Container Registry with a
  read-only (`read:packages`) token.
- **Images are built on GitHub, never on the droplet** (`.github/workflows/images.yml`, run by hand or
  on a `v*` tag), because building needs more memory than 2 GB. The droplet only pulls them.
- `deploy/deploy.sh` deploys a release: pull images, back up the database, run migrations, then start.
  A failed migration stops the deploy and leaves the running shop untouched.
- `.env.production` lives only on the server (and a copy on the owner's Mac), never in git.

### Domain and DNS (Cloudflare)
- `bagstreetke.com` registered on Cloudflare Registrar.
- `A` records for `@`, `www`, `admin` and `api` point at the droplet, DNS-only (grey cloud), so Caddy
  gets the certificates itself.
- `media.bagstreetke.com` is the R2 bucket's custom domain, proxied through Cloudflare's cache.

### HTTPS and the sites
- Caddy gets Let's Encrypt certificates automatically and renews them.
- `bagstreetke.com` (storefront), `www` (redirects to it), `admin.bagstreetke.com` and
  `api.bagstreetke.com` are all up. HSTS and a Content-Security-Policy are set on every site.
- All 21 database migrations applied; the first admin account created.
- Favicons and app icons from the Bagstreet seal on the storefront and admin.

### Images (Cloudflare R2)
- Bucket `bagstreet-media` for product photos, served from `media.bagstreetke.com`, no `r2.dev` URL.
- Bucket `bagstreet-backups`, private.
- One API token per bucket, each scoped to its own bucket only. Checked: each token is refused on the
  other bucket.

### Payments (Paystack)
- Test mode verified end to end on the live server first.
- Switched to the **live** key, webhook URL registered with Paystack, webhook secret set.
- Real KES 1 payment from a phone: M-Pesa prompt, order confirmed and paid, ledger entry recorded,
  webhook answered 200.
- Refund rehearsal **not possible yet**: Paystack's minimum refund is KES 5 and the test order was KES 2.

### Email (Resend + Cloudflare Email Routing)
- Resend sends as `orders@bagstreetke.com` from its Ireland region.
- DKIM, SPF (on the `send` subdomain) and DMARC (`p=none` for now) set. A real password-reset email
  arrived in the inbox, not spam, with **SPF, DKIM and DMARC all passing**.
- Cloudflare's "this domain sends no email" records were replaced with real ones.
- Cloudflare Email Routing forwards `orders@bagstreetke.com` to the shop's Gmail, so customer replies
  arrive.

### Backups
- `deploy/backup.sh` runs nightly from cron at 02:15 UTC (05:15 Nairobi). It dumps the database,
  checks the dump, and uploads it to `bagstreet-backups`. It only ever adds files, so a wiped or
  compromised server can't delete the offsite copies.
- Local dumps are kept 14 days; offsite dumps 30 days (R2 lifecycle rule).
- Every deploy also takes a pre-deploy dump, for rolling back a release that changed the schema.
- healthchecks.io watches the nightly run and emails when a backup fails or doesn't run.
- **Restore tested** from the offsite copy: every table's row count matched the live database.

---

## Remaining

### Tomorrow (12 Dec)

**1. Automatic deploys, so nobody has to log in to release.**
Today a release means: merge, start the image build, wait, SSH in, run `deploy.sh`. The plan:

- One GitHub Actions workflow: on a version tag (`git tag v1.0.1 && git push --tags`) it builds the
  images, then deploys them.
- The deploy step connects over SSH with a **new key used only by GitHub**. On the server that key is
  locked in `authorized_keys` with `command="…/deploy/deploy.sh"` plus `no-pty`, `no-port-forwarding`
  and similar, so even if it leaked it could only run a deploy, never open a shell.
- The host, port, key and the server's host fingerprint go in GitHub **secrets** in a `production`
  environment. Optionally that environment requires the owner's approval before a deploy runs.
- `deploy.sh` also runs `git pull`, so changes to the compose file, Caddyfile and scripts arrive with
  the images.
- Deploy a pinned tag (`sha-…`) rather than `latest`, so rolling back is "deploy the previous tag".
- After deploying, the workflow checks `https://api.bagstreetke.com/health/ready` and fails loudly if
  the shop isn't healthy.

**2. Monitoring alerts.**
- UptimeRobot (or Better Stack): the storefront, admin and `/health/ready` every 5 minutes, alerting the
  shop's Gmail. It also warns before a certificate expires.
- DigitalOcean alert policies: disk over 80%, memory over 90% for 10 minutes, CPU over 90% for
  10 minutes. Check whether the disk alert covers the `/mnt/bagstreet` volume; if not, make
  `backup.sh` fail when that volume is over 85% full, so healthchecks.io alerts instead.

**3. Replace the R2 tokens.** Their secrets appeared in screenshots during setup. Create new tokens,
update `.env.production`, restart the API, run `backup.sh` once, then delete the old tokens.

**4. Search and link previews (SEO).** Code fixes, best done before the real catalogue is uploaded:
- **Sitemap:** `/sitemap.xml` currently returns the homepage. Serve a real one listing products,
  categories and policy pages, generated from the database, and point to it from `robots.txt`.
- **Readable product URLs:** `/products/brown-leather-tote` instead of `/products/123`, with old
  number links redirecting. Cheap now, harder once Google has indexed the number URLs.
- **Link previews for WhatsApp, Facebook and Instagram:** page titles and images are set by JavaScript,
  which those apps don't run, so every shared product shows the homepage title and no photo. Serve the
  right title, description and product photo in the page itself for those crawlers.
- **Keep private pages out of Google:** `noindex` on cart, checkout, account, order and password pages.
- **Product feed for Google Merchant Center** (free listings in Google's Shopping tab): an endpoint
  listing products with price, stock and photo.

Owner, about an hour (free): Google Search Console (verify with a TXT record in Cloudflare, submit the
sitemap), Google Business Profile (Maps and "handbags Nairobi" searches), Google Merchant Center once
the feed exists.

### Before announcing the shop
- Write own product descriptions (material, size, colour; not supplier text) and photo alt text.
- Hero banner uploaded in admin; test product deactivated; unpaid test order cancelled.
- Real catalogue: products, photos, prices and stock.
- Policies: privacy, returns, delivery, terms. ODPC registration; KRA position with an accountant
  (see [roadmap.md](roadmap.md)).
- Staff accounts: strong unique passwords. Staff MFA is still to build (a launch gate).
- Full smoke test on production, including a refund of at least KES 5.

### Later
- Raise DMARC to `p=quarantine` after 2–3 weeks of clean sending.
- Link preview image (`og:image`) so WhatsApp shows a picture when a product is shared.
- Weekly snapshot of the `/mnt/bagstreet` volume (droplet backups don't include it).
- Backups of the R2 product images, and a written recovery target (how much data can be lost, how fast
  the shop must be back).
- Fix: with no email key configured, the outbox marks emails sent without sending them. Harmless now
  that Resend is set up, but they should stay queued instead.
