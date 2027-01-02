# Public-register listings: import and go-live runbook

The `/ndis-providers` and `/aged-care-providers` pages come from the
`registerlistings` collection. They are **not** Providers: no account, no
contact details, never counted as "accepting enquiries", never used for
matching. See `src/models/RegisterListing.ts`.

## 1. NDIS listings: the NDIS Commission's own file

1. In a browser, open
   https://www.ndiscommission.gov.au/provider-registration/find-registered-provider
   and choose **Download all provider register data (CSV)**. It is about 58 MB
   and takes around 3 minutes. The site does not answer the server, so it has
   to be downloaded on a computer and copied over.
2. Run the report. It changes nothing:

```bash
npm run import:ndis -w apps/api -- "<path>/registered-providers.csv"
```

3. Read the totals and the lists it saves (revoked, not in the file, check by
   hand, same registration, new, updated).
4. Only when the report is approved, run it again with `--confirm` and
   `--extra-supports=keep` or `drop` (and `--remove-missing` to also take off
   the listings that are not in the file). A copy of every NDIS listing is saved
   first, and the command to undo the run is printed at the end.
5. Run `npx tsx src/scripts/geocodeSuburbs.ts` in `apps/api` for new suburbs.

The file lists **revoked** providers too: only "Approved" ones are used. Claimed
listings, waiting claims, page addresses and removal requests are kept.
The data is CC BY 4.0: the public pages must credit the NDIS Commission
("© Commonwealth of Australia") once listings come from it. Checks:
`npm run test:official-register -w apps/api`.

## 1b. Aged care listings: the older export

NDIS rows in this export are ignored unless `--include-ndis` is given.


```bash
cd apps/api
npm run import:register -- "<path>/providers.jsonl" --dry-run   # report only, writes nothing
npm run import:register -- "<path>/providers.jsonl"             # writes to MONGODB_URI
```

* Only register facts are read: name, register type, state, suburbs,
  recognised service names, the provider's own website. Any prose in the
  source file (descriptions, FAQs, titles, phone numbers) is ignored on
  purpose.
* Safe to re-run: it upserts on `(type, slug)` and never resets a claim
  (`claimStatus`) or the import date of an existing listing.
* About 26,500 listings take about a minute.

## 2. Production wiring (nginx + API env)

1. Use the updated `deploy/nginx-soldirectory.conf`. It proxies
   `/sitemap*.xml` (the sitemap index and its parts) and
   `/ndis-providers/*`, `/aged-care-providers/*` to the API, which returns
   the built `index.html` with real title, meta, canonical, JSON-LD and a
   plain-HTML copy of the page, so crawlers that don't run JavaScript still
   see the content. If the API is down nginx falls back to the plain SPA.
2. API env: `SITE_URL` (canonical/sitemap base, already in `.env.example`),
   and `WEB_DIST_DIR` if the API isn't started from `apps/api`.
3. Indexing stays off until you build the web app with
   `VITE_ALLOW_INDEXING=true` **and** remove `Disallow: /` from robots.txt.

## 3. Claim requests

Businesses use "Is this your business?" on a provider page. Requests are
saved in `claimrequests` and listed at **/admin/claims** (admin login).
Compare each with the business's own website, then Verify or Reject.
Verifying marks the listing "claimed"; the business still signs up as a
normal provider. An email goes to `ADMIN_NOTIFY_EMAIL` (or
`ADMIN_NOTIFICATION_EMAIL`) if set.

## How often

The register data should be refreshed **every week**. The `register-freshness` job runs every Monday and emails the admin when either register
was last imported more than `REGISTER_MAX_AGE_DAYS` (default 8) days ago. The import itself is still run by hand from a downloaded export:
nothing fetches the registers automatically. The public register pages promise only
"at least every month", so that sentence stays true if a week is missed.

## Telling n8n when an import finishes

After a real import (not `--dry-run`) the script calls the n8n webhook so the stale-content check runs straight away
(`POST /api/automation/stale-check` is then called by the n8n workflow). Set these in `apps/api/.env` on the server:

```
N8N_REGISTER_IMPORT_WEBHOOK_URL=https://solbusiness.app.n8n.cloud/webhook/soldirectory-register-import
N8N_WEBHOOK_TOKEN=<the webhook token n8n gave you>
N8N_STALE_CHECK_LIMIT=500
```

The request is `POST` with `Authorization: Bearer <token>` and body `{"limit": 500, "reason": "register import completed"}`.
If either variable is empty nothing is sent. A failed call is retried once and never fails the import; the script prints
whether n8n was told.
