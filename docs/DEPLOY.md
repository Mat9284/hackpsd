# Put Blockprint online, no terminal needed

Everything here happens in a web browser. It takes about 15 minutes and both services have free tiers.

You'll use:
- **Supabase** (database, logins, file storage): https://supabase.com
- **Vercel** (runs the website): https://vercel.com. Sign in with your GitHub account.

---

## 1. Create the database (Supabase)

1. Go to https://supabase.com/dashboard → **New project**. Pick a name and a strong database password (save it somewhere), and choose the region closest to your players.
2. Wait about 2 minutes for it to finish setting up.
3. In the left sidebar open **SQL Editor** → **New query**.
4. Open [`supabase/setup.sql`](../supabase/setup.sql) on GitHub, click the **Copy raw file** button, paste it into the editor and press **Run**.
   You should see "Success. No rows returned".
5. Check it worked: **Table Editor** should list `categories` (10 rows), `schematics`, `profiles`, `likes` and `upload_intents`. **Storage** should show two buckets, `schematics` and `media`.

### Copy your keys

Open **Project Settings → API Keys** (and **Data API** for the URL). You need three values for step 2:

| Name in Vercel | Where in Supabase |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL, e.g. `https://abcd1234.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key (`sb_publishable_…`) |
| `SUPABASE_SECRET_KEY` | Secret key (`sb_secret_…`). **Never share this one.** |

> Older projects show "anon" and "service_role" keys instead. Use those: the anon key for the publishable key, service_role for the secret key.

---

## 2. Launch the website (Vercel)

1. Go to https://vercel.com/new and **Import** the `hackpsd` repository.
   - Vercel builds the repository's main branch. If Blockprint is still on a `claude/...` branch, merge its pull request first (or ask Claude to open one).
2. Framework preset: **Next.js** (detected automatically). Leave the build settings alone.
3. Open **Environment Variables** and add:

   | Key | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | from step 1 |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | from step 1 |
   | `SUPABASE_SECRET_KEY` | from step 1 |
   | `NEXT_PUBLIC_SITE_URL` | `https://<your-project>.vercel.app` (fix it after the first deploy if the name differs) |
   | `CRON_SECRET` | any long random text, e.g. 40 random letters and numbers |

4. Press **Deploy**. After a couple of minutes you get a link like `https://hackpsd.vercel.app`.

---

## 3. Connect logins to your site (Supabase)

1. Supabase → **Authentication → URL Configuration**:
   - **Site URL**: your Vercel link, e.g. `https://hackpsd.vercel.app`
   - **Redirect URLs** → Add: `https://hackpsd.vercel.app/auth/callback`
2. If your Vercel link differs from what you entered for `NEXT_PUBLIC_SITE_URL`, fix it in Vercel → **Settings → Environment Variables**, then **Deployments → ⋯ → Redeploy**.

Now open your site, click **Sign in**, enter your email and click the link you receive. You're in. Try **Upload**.

> Supabase's built-in email is limited to a few sign-in emails per hour, which is fine for testing. Before launch, add your own email sender under **Authentication → Emails → SMTP Settings** (e.g. Resend, Postmark, Amazon SES).

---

## Optional extras

### "Continue with Discord / GitHub / Google" buttons
1. Supabase → **Authentication → Sign In / Providers** → enable Discord (for example) and follow its instructions for the client ID and secret.
2. In Vercel add `NEXT_PUBLIC_AUTH_PROVIDERS` = `discord` (or `discord,github,google`), then redeploy.

### Make yourself an admin (moderation)
Supabase → **Table Editor → profiles** → find your row → set `is_admin` to `true`. Your account menu then shows **Moderation** (`/admin`), where reported schematics and comments wait for you. Admins can also delete any upload or comment.

### Get found on Google
Once the site is on its real domain, add it to [Google Search Console](https://search.google.com/search-console) and submit `https://your-domain/robots.txt`. The schematic sitemaps listed there update themselves as people upload.

### Bigger uploads
The default limit is 100 MB per schematic. Supabase's free plan caps single files at 50 MB, so on the free plan set `NEXT_PUBLIC_MAX_UPLOAD_MB` = `50`.

### Move files to AWS S3 or Azure later
See "Switching storage" in the [README](../README.md#switching-storage-to-s3-or-azure). It's only environment variables in Vercel, plus a CORS setting on the bucket. Files uploaded before the switch keep working.

---

## Updating the site

Vercel redeploys automatically whenever new code lands on the main branch, so you never have to run anything yourself.

When an update adds a new file to `supabase/migrations`, also run **just that new file** in the SQL Editor (each file is listed in order in `setup.sql`, under a `-- =====` heading). Don't re-run `setup.sql` on a database that's already set up.

## If something goes wrong

| Symptom | Fix |
| --- | --- |
| Home page shows "No builds yet" and zeros | Expected on a new site. Upload something. |
| Sign-in link opens the site but you're not signed in | Redirect URL missing or wrong in step 3. |
| "Upload expired or not found" | The upload took over 2 hours, or the database setup is missing. Re-run step 1.4 on a new project. |
| Upload stops at 0% | Supabase's file size limit is lower than the file. See "Bigger uploads". |
| Vercel build fails | Check all three Supabase variables are set, then redeploy. |
