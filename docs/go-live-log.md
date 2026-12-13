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

## 13 Dec

- **Automatic deploys** (PR #32, #33). `gh workflow run images.yml --ref main`, or a `v*` tag, builds
  the images and deploys them. GitHub's SSH key can only run `deploy/remote-deploy.sh`. The first run
  deployed on its own and passed the health check. Rollback: `gh workflow run deploy.yml -f tag=<older>`.
  See [deployment.md](deployment.md#deploying-updates).
- **Search and link previews** (PR #34): `/sitemap.xml`, `/merchant-feed.xml`, product previews for
  WhatsApp and Facebook, `noindex` on private pages, old number links moved to slug URLs. Checked on
  the live site.
- **Fresh start:** after a backup to R2, the 4 test orders and their payment records, both test
  products, the category and both delivery areas were deleted. The admin account and hero banner stay.

---

## Remaining

### This evening
**Monitoring alerts.**
- UptimeRobot (or Better Stack): the storefront, admin and `/health/ready` every 5 minutes, alerting the
  shop's Gmail. It also warns before a certificate expires.
- DigitalOcean alert policies: disk over 80%, memory over 90% for 10 minutes, CPU over 90% for
  10 minutes. Check whether the disk alert covers the `/mnt/bagstreet` volume; if not, make
  `backup.sh` fail when that volume is over 85% full, so healthchecks.io alerts instead.

### Owner, in the admin, before the first customer
1. Delivery areas with prices (checkout needs at least one), then categories, then products with
   stock and photos.
2. Write your own product descriptions (material, size, colour; not supplier text) and photo alt text.
3. One real order end to end on a cheap item of at least KES 5: M-Pesa prompt, payment confirmed,
   customer and staff emails, marked delivered, then a refund recorded.
4. Read the policy pages (delivery, returns, privacy, terms) so fees, windows and contacts are right.

### Owner, on Google, once the real catalogue and photos are up (free, about an hour)
- **Google Search Console:** add `bagstreetke.com` as a Domain property, verify with the TXT record
  in Cloudflare DNS, then under Sitemaps submit `https://bagstreetke.com/sitemap.xml`.
- **Google Merchant Center** (free listings in Google's Shopping tab): add
  `https://bagstreetke.com/merchant-feed.xml` as a scheduled feed fetched daily. Fix anything its
  diagnostics flag.
- **Google Business Profile:** for Maps and searches like "handbags Nairobi".

### Before announcing the shop
- ODPC registration; KRA position with an accountant (see [roadmap.md](roadmap.md)).
- Only the owner has an admin account, with a strong unique password, until staff MFA is built
  (a launch gate for adding staff).

### Later
- Raise DMARC to `p=quarantine` after 2–3 weeks of clean sending.
- Weekly snapshot of the `/mnt/bagstreet` volume (droplet backups don't include it).
- Backups of the R2 product images, and a written recovery target (how much data can be lost, how fast
  the shop must be back).
- Merchant feed: one item per colour/size (`item_group_id`) if Google asks for it.
- Fix: with no email key configured, the outbox marks emails sent without sending them. Harmless now
  that Resend is set up, but they should stay queued instead.
