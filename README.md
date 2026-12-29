# Hisably

<div align="center">

<img src="public/logo.png" alt="Hisably logo" width="150">

</div>

Hisably is a private, invite-only expense ledger for the people the admin invites.
Each user signs in with an ID and password created by the admin, sees only
their own expenses, and receives only their own notifications.

## Features

- **Private by design** — no public signup; accounts are created only from
  `/admin`, gated by the admin's access code. Row Level Security keeps every
  user's expenses, summaries and push subscriptions isolated.
- **Expense tracking** — add, edit and delete daily expenses with amount and
  optional description. Expense dates are assigned server-side (IST) and
  can't be backdated or changed.
- **History & analytics** — monthly history, historical summaries and
  spending charts.
- **Notifications** — daily and month-end Web Push totals per user/device,
  including installed iPhone PWAs.
- **PWA** — installable standalone app with the Hisably icon.

## Design

Clean, luxury design in Hisably green — deep-green panels, light-green
accents on a pale-green background, serif display typography.

## Tech stack

React, TypeScript, Vite, Tailwind CSS, shadcn/ui, Recharts ·
Supabase (Postgres, Auth, notification Edge Function) ·
Vercel (hosting + same-origin admin serverless function) · Web Push (VAPID)

## Setup

See [SETUP.md](SETUP.md) for the Supabase SQL and the exact split of
secrets between Supabase (notifications only) and Vercel (admin + app).

---

<div align="center">
  <b>Hisably</b><br>
  Made by <b>Divyansh Sood</b>
</div>
