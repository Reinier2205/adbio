# Portfolio Pulse — Setup Notes

The app uses a Cloudflare Pages Function (`functions/api/records.js`) backed by **KV** to store weekly records.

## One-time Cloudflare setup

1. In the Cloudflare dashboard → **Workers & Pages → adbio** → **Settings → Functions**.
2. Under **KV namespace bindings**, add:
   - Variable name: `PORTFOLIO_RECORDS`
   - KV namespace: create a new namespace called `portfolio-records` (or reuse an existing one)
3. Redeploy (push a commit) so the binding takes effect.

## How it works

| Method | Path | Action |
|--------|------|--------|
| GET | /api/records | Return all records sorted by date descending |
| POST | /api/records | Upsert a record `{ date, total, funds[] }` |
| DELETE | /api/records/:date | Delete the record for that date |

Records are stored as a single JSON array under KV key `"records"`.

## Local dev

```bash
cd findashboard
npx wrangler pages dev portfolio-pulse-source/dist --kv PORTFOLIO_RECORDS
```
