# DelNorte Setup Guide

## Prerequisites

- Node.js 18+ installed
- Cloudflare account
- Supabase account
- Git (for version control)

## Step 1: Database Setup (Supabase)

### 1.1 Create Supabase Project

1. Go to [supabase.com](https://supabase.com)
2. Click "New Project"
3. Fill in:
   - **Project Name**: delnorte-camino
   - **Database Password**: (generate a strong password and save it)
   - **Region**: Choose closest to your users
4. Wait for project to be created (~2 minutes)

### 1.2 Run Database Migration

1. In your Supabase project dashboard, click "SQL Editor"
2. Click "New Query"
3. Copy the entire contents of `migrations/001_initial_schema.sql`
4. Paste into the SQL Editor
5. Click "Run"
6. Verify success (should see "Success. No rows returned")

### 1.3 Get Supabase Credentials

1. Go to Project Settings → API
2. Copy these values (you'll need them later):
   - **Project URL** (looks like: `https://xxxxx.supabase.co`)
   - **anon/public key** (starts with `eyJ...`)

## Step 2: Cloudflare Setup

### 2.1 Install Wrangler CLI

```bash
cd DelNorte
npm install
```

### 2.2 Login to Cloudflare

```bash
npx wrangler login
```

This will open a browser window to authenticate.

### 2.3 Set Environment Secrets

```bash
# Set Supabase URL
npx wrangler secret put SUPABASE_URL
# When prompted, paste your Supabase Project URL

# Set Supabase Anon Key
npx wrangler secret put SUPABASE_ANON_KEY
# When prompted, paste your Supabase anon/public key
```

## Step 2b: Strava Integration (Optional)

Skip this section if you don't need Strava import. The app works fully without it.

### 2b.1 Create a Strava API Application

1. Log in at [strava.com](https://www.strava.com) and go to **Settings → My API Application** (or visit https://www.strava.com/settings/api directly).
2. Fill in the form:
   - **Application Name**: DelNorte Camino Tracker (or anything you like)
   - **Category**: Other
   - **Club**: leave blank
   - **Website**: your Worker URL (e.g. `https://delnorte.<your-subdomain>.workers.dev`)
   - **Authorization Callback Domain**: your Worker hostname, e.g. `delnorte.<your-subdomain>.workers.dev`
     - For local development use `localhost`
3. Click **Save** and note your **Client ID** and **Client Secret**.

### 2b.2 Run the Strava Migration

1. In your Supabase project dashboard, open the **SQL Editor**.
2. Create a new query and paste the contents of `migrations/002_strava_integration.sql`.
3. Click **Run** and verify success.

This creates the `strava_connections` table (service-role only) and the `imported_activities` table.

### 2b.3 Set Strava Secrets in Cloudflare

```bash
# Strava OAuth client ID (number shown on the Strava API page)
npx wrangler secret put STRAVA_CLIENT_ID

# Strava OAuth client secret
npx wrangler secret put STRAVA_CLIENT_SECRET

# Redirect URI registered in the Strava app settings
# Production example: https://delnorte.<your-subdomain>.workers.dev/auth/strava/callback
npx wrangler secret put STRAVA_REDIRECT_URI

# Random secret for signing the OAuth state parameter
# Generate one with: openssl rand -hex 32
npx wrangler secret put STRAVA_STATE_SECRET

# Supabase service role key (for token storage — not the anon key)
# Found in Supabase Dashboard → Project Settings → API → service_role
npx wrangler secret put SUPABASE_SERVICE_KEY
```

### 2b.4 Local Development (.dev.vars)

Copy `.dev.vars.example` to `.dev.vars` and fill in all five Strava variables alongside the existing Supabase ones. The `STRAVA_REDIRECT_URI` for local development should be `http://localhost:8787/auth/strava/callback`; make sure your Strava API app has `localhost` as an allowed callback domain.

## Step 3: Deploy Worker

```bash
npx wrangler deploy
```

You should see output like:
```
✨ Deployment complete
🌎 https://delnorte.<your-subdomain>.workers.dev
```

Save this URL - this is your API endpoint!

## Step 4: Update Frontend Configuration

1. Open `public/scripts/config.js`
2. If you deployed to a custom domain or want to use relative URLs, update `API_BASE_URL`:
   ```javascript
   const CONFIG = {
       API_BASE_URL: '/api', // For same-origin deployment
       // OR
       API_BASE_URL: 'https://delnorte.your-subdomain.workers.dev/api', // For CORS
       // ...
   };
   ```

## Step 5: Deploy Static Assets

The static files (HTML, CSS, JS) are automatically deployed with your Worker thanks to the `[site]` configuration in `wrangler.toml`.

After running `npx wrangler deploy`, your app is live!

## Step 6: Verify Setup

1. Visit your Worker URL: `https://delnorte.<your-subdomain>.workers.dev`
2. You should see the login screen
3. Try logging in as:
   - Reinier
   - Annelié
   - Drikkie
   - Lettie

## Step 7: Customize Travelers (Optional)

If you need to change traveler names:

1. Go to Supabase Dashboard → Table Editor → `travelers`
2. Click on a row to edit
3. Update the `name` field
4. Save changes

## Development Mode

To run locally for development:

```bash
# Terminal 1: Run the worker locally
npx wrangler dev

# The app will be available at http://localhost:8787
```

### Local Development Notes:

- Wrangler dev creates a local environment
- Still connects to your production Supabase database
- Changes to code auto-reload
- Perfect for testing before deploying

## Monitoring & Debugging

### View Live Logs

```bash
npx wrangler tail
```

This streams real-time logs from your deployed Worker.

### Check Deployment Status

```bash
npx wrangler deployments list
```

### Analytics

Visit your Cloudflare Dashboard → Workers & Pages → delnorte to see:
- Request counts
- Error rates
- Response times

## Common Issues

### Issue: "Unable to find Supabase credentials"

**Solution**: Make sure you ran the `wrangler secret put` commands in Step 2.3

### Issue: Login not working

**Solutions**:
1. Check browser console for errors
2. Verify Supabase is running: visit your Supabase Project URL
3. Check that traveler names match exactly (case-sensitive)

### Issue: CORS errors in browser

**Solution**: If frontend is on different domain than API:
1. Update `corsHeaders` in `src/index.js` to allow your frontend domain
2. Redeploy: `npx wrangler deploy`

### Issue: Changes not appearing

**Solutions**:
1. Hard refresh: Ctrl+Shift+R (Windows) or Cmd+Shift+R (Mac)
2. Clear browser cache
3. Verify deployment: `npx wrangler deployments list`

## Database Backup

### Export Data

1. Go to Supabase Dashboard
2. Click "Database" → "Backups"
3. Enable daily backups (recommended)
4. Can also export manually via SQL:

```sql
-- Export all activities
COPY (SELECT * FROM activities) TO STDOUT WITH CSV HEADER;
```

## Custom Domain (Optional)

### Add Custom Domain

1. Go to Cloudflare Dashboard
2. Workers & Pages → delnorte → Settings → Domains & Routes
3. Click "Add Custom Domain"
4. Enter: `camino.yourdomain.com`
5. Follow DNS setup instructions

## Environment Variables Reference

| Variable | Description | Example |
|----------|-------------|---------|
| `SUPABASE_URL` | Your Supabase project URL | `https://xxxxx.supabase.co` |
| `SUPABASE_ANON_KEY` | Supabase anonymous/public key | `eyJhbGci...` |
| `SUPABASE_SERVICE_KEY` | Supabase service role key (Strava token storage) | `eyJhbGci...` |
| `STRAVA_CLIENT_ID` | Client ID from your Strava API app | `12345` |
| `STRAVA_CLIENT_SECRET` | Client secret from your Strava API app | `abc123...` |
| `STRAVA_REDIRECT_URI` | OAuth callback URL registered in Strava | `https://delnorte.x.workers.dev/auth/strava/callback` |
| `STRAVA_STATE_SECRET` | Random secret for signing OAuth state (HMAC-SHA256) | 32-byte hex from `openssl rand -hex 32` |

## Next Steps

1. **Add Custom Travelers**: Update the `travelers` table in Supabase
2. **Customize Training Phases**: Edit dates in `public/scripts/config.js`
3. **Add Pilates Videos**: Update via the Strength & Stretch page
4. **Start Logging Activities**: Begin tracking walks, Pilates, etc!

## Support

- Supabase Docs: https://supabase.com/docs
- Wrangler Docs: https://developers.cloudflare.com/workers/wrangler/
- Cloudflare Workers: https://developers.cloudflare.com/workers/

## Deployment Checklist

- [ ] Supabase project created
- [ ] Database migration `001_initial_schema.sql` run successfully
- [ ] Supabase credentials copied
- [ ] Wrangler logged in
- [ ] Secrets set (SUPABASE_URL, SUPABASE_ANON_KEY)
- [ ] Worker deployed
- [ ] App accessible at Worker URL
- [ ] Login working with all 4 travelers
- [ ] Can create activities
- [ ] Dashboard showing data

**Strava integration (optional)**:
- [ ] Strava API application created at strava.com/settings/api
- [ ] Callback domain set to your Worker hostname
- [ ] Database migration `002_strava_integration.sql` run successfully
- [ ] Secrets set (STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET, STRAVA_REDIRECT_URI, STRAVA_STATE_SECRET, SUPABASE_SERVICE_KEY)
- [ ] Worker redeployed after adding secrets
- [ ] Connect flow working (Settings → Connect Strava)

---

**Ready to train for Camino del Norte! 🥾⛰️**
