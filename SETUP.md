# Hisably setup

Private multi-user expense ledger for at most 3 users. No public signup:
accounts are created only from `/admin` with Divyansh's admin access code.

Admin account management runs as a same-origin Vercel serverless function
(`api/admin/[...path].ts`), not a Supabase Edge Function, so the admin
session cookie is first-party (`HttpOnly; Secure; SameSite=Lax`) and the
enter-once unlock works reliably on Safari/iOS. Only the notification
sender remains a Supabase Edge Function (cron-called, no browser cookie).

## 1. Supabase (new project)

1. Run `supabase/migrations/20261229000000_hisably_init.sql` in the SQL editor
   (or `supabase db push` if the CLI is linked).
2. Auth → Providers → Email: keep enabled, **disable public signups**
   ("Allow new users to sign up" off) and turn **off email confirmation**
   (login IDs map to `username@hisably.local`, which can't receive mail).
3. Deploy only the notification edge function:
   `supabase functions deploy send-notifications` (or via dashboard).
   There is no admin edge function anymore.
4. Edge Function secrets (Supabase → Edge Functions → Secrets) — these are
   the **only** secrets that belong in Supabase:
   - `CRON_SECRET` — any long random string (for the notification cron)
   - `VAPID_SUBJECT` — `mailto:<your email>`
   - `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` — a fresh VAPID keypair
     (do not reuse the old ledger's keys)
   - `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` are provided automatically
     to edge functions.
   - Do **not** put `ADMIN_*` secrets or `ALLOWED_ORIGIN` here; admin no
     longer runs on Supabase.

## 2. Vercel

Connect the `Sood-Archive/hisably` repo and add these env vars.

Browser-safe (Production + Preview):

- `VITE_SUPABASE_URL` — `https://<project-ref>.supabase.co`
- `VITE_SUPABASE_ANON_KEY` — the anon/publishable key
- `VITE_VAPID_PUBLIC_KEY` — same public key as the edge function secret

Server-only (Production; mark sensitive). Add to Preview only if `/admin`
must work on preview deployments — it manages the real accounts, so
Production-only is the safer default:

- `SUPABASE_URL` — same URL as above, without the `VITE_` prefix
- `SUPABASE_SERVICE_ROLE_KEY` — the service role / secret key. Server only;
  it must never reach the browser, so never give it a `VITE_` prefix.
- `ADMIN_ACCESS_CODE_SALT` and `ADMIN_ACCESS_CODE_HASH` — generate locally:
  `node scripts/hash-admin-code.mjs "your-admin-code"`
- `ADMIN_SESSION_SECRET` — any long random string

Local development: `npm run dev` serves the UI only; `/admin` needs the
serverless function, so use `npx vercel dev` with the vars above in
`.env.local` (gitignored — see `.env.example`).

## 3. Notifications cron

Schedule a daily POST to
`https://<project-ref>.supabase.co/functions/v1/send-notifications`
with header `x-cron-secret: <CRON_SECRET>` (Supabase pg_cron + pg_net,
or any external cron). It sends each user their own daily total, plus a
month-end total on the last day of the month (IST).

## 4. First use

Open `https://<your-domain>/admin`, unlock with the admin code (enter once;
the first-party cookie keeps you unlocked), and create up to 3 accounts.
Give each person their ID and the password you set — passwords are hashed,
can't be viewed later, and users can't change them; reset from `/admin`
if needed.
