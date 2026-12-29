# 🌐Hisably

<div align = "center">

<img src="public/logo.png" alt="Logo" width="150">

</div>

Hisably is a private, invite-only multi-user expense ledger. There is no public signup — accounts are created only by the admin, and every user sees only their own expenses and receives only their own notifications.

It helps track daily spending, view expense history, analyze spending patterns, and receive reminders to keep the ledger updated.

<br>

<div align = "center">

![Website](https://img.shields.io/website?url=https%3A%2F%2Fhisably-one.vercel.app%2F&up_message=Online&down_message=Offline&style=flat&label=%F0%9F%8C%90%20Website)
![Vercel](https://img.shields.io/badge/Vercel-Online-000000?style=flat&logo=vercel&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Online-3ECF8E?style=flat&logo=supabase&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Installable-5A0FC8?style=flat&logo=pwa&logoColor=white)
![Web Push](https://img.shields.io/badge/Web%20Push-Enabled-F59E0B?style=flat&logo=googlechrome&logoColor=white)

</div>

<br>

## 💠Tech Stack

▫️<b>FrontEnd : </b>React, TypeScript, Tailwind CSS, Vite<br>
▫️<b>UI : </b>shadcn/ui, Base UI<br>
▫️<b>Charts : </b>Recharts<br>
▫️<b>BackEnd : </b>Vercel Serverless Function (admin), Supabase Edge Function (notifications), Deno<br>
▫️<b>Database : </b>PostgreSQL (Supabase)<br>
▫️<b>Auth : </b>Supabase Auth, Row Level Security<br>
▫️<b>APIs : </b>REST APIs, Web Push<br>
▫️<b>Deployment : </b>Vercel, Supabase<br>
▫️<b>Others : </b>PWA, Service Worker, VAPID<br>

<br>

## 💠Features

#### ▫️Private Accounts
> No public signup. The admin creates every account from `/admin` and hands over the login ID and password. Users cannot change their password — it stays what the admin set.

#### ▫️Expense Tracking
> Add, edit, and delete daily expenses with amount and optional description. Expense dates are assigned automatically using IST and cannot be backdated or changed.

#### ▫️Data Isolation
> Row Level Security keeps every user's expenses, historical summaries, and push subscriptions completely separate. The admin manages accounts only and cannot view anyone's expenses.

#### ▫️History & Records
> View expenses grouped by day, navigate between months, and view historical monthly spending summaries.

#### ▫️Analytics
> Visualize daily and monthly spending with charts along with average daily spending and highest spending days.

#### ▫️PWA
> Install Hisably as a standalone app on supported devices, including iPhone through Safari's Add to Home Screen.

#### ▫️Notifications
> Receive daily and month-end totals through Web Push notifications, per user and per device, including support for installed iPhone PWAs.

#### ▫️Admin Dashboard
> `/admin` is gated by a one-time admin access code with a persistent secure session. Create, reset passwords for, disable, or delete accounts — as many as needed.

<br>

## 💠Design

> Hisably follows a clean, luxury design with a pale-green background, deep-green panels, light-green accents, and serif display typography that gives important spending numbers more visual emphasis.

<br>

## 💠Screenshots

### ▫️Login

<p>
  <img src="assets/login.png" alt="Login" width="80%">
</p>

### ▫️Dashboard

<p>
  <img src="assets/dashboard.png" alt="Dashboard" width="80%">
</p>

### ▫️Admin

<p>
  <img src="assets/admin.png" alt="Admin" width="80%">
</p>

<br>

## 💠Architecture

```text
Frontend (Vercel)
   │
   ├──▶ Supabase Auth + PostgreSQL (RLS per user)
   ├──▶ Vercel Serverless Function (/api/admin — account management)
   └──▶ Supabase Edge Function (send-notifications — Web Push)
```

The admin API runs as a same-origin Vercel function so its session cookie stays first-party and works reliably on Safari/iOS. Sensitive keys live only in server-side environment variables and never reach the browser.

<br>

## 💠Project Structure
```
hisably/
├── api/
│   └── admin/[...path].ts
├── assets/
├── public/
├── scripts/
│   └── hash-admin-code.mjs
├── src/
│   ├── components/
│   ├── lib/
│   ├── pages/
│   ├── App.css
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── supabase/
│   ├── functions/send-notifications/
│   ├── migrations/
│   └── config.toml
├── index.html
├── package.json
├── vercel.json
└── README.md
```
<br>

## 💠Run Project Locally

After cloning / forking the repository:

▫️Frontend
```bash
git clone https://github.com/Sood-Archive/hisably.git
cd hisably
npm install
npm run dev
```
▫️Production Build
```bash
npm run build
```
▫️Database
```text
Run the SQL files in supabase/migrations/ in the Supabase SQL Editor,
then disable public signups, anonymous sign-ins and email confirmation
in Supabase Auth settings.
```
▫️Notifications Backend
```bash
supabase secrets set CRON_SECRET=
supabase secrets set VAPID_PUBLIC_KEY=
supabase secrets set VAPID_PRIVATE_KEY=
supabase secrets set VAPID_SUBJECT=mailto:you@example.com
supabase functions deploy send-notifications
```
<br>

## 💠Environment Variables

Create a `.env.local` file in the project root:
```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_VAPID_PUBLIC_KEY=
```

Server-only variables on Vercel (never prefix these with `VITE_`):
```
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
ADMIN_ACCESS_CODE_SALT=
ADMIN_ACCESS_CODE_HASH=
ADMIN_SESSION_SECRET=
```

Generate the admin access code hash with:
```bash
node scripts/hash-admin-code.mjs "your-admin-code"
```

<br>

---

<p align="center">
  <b>Hisably</b>
  <br>
  <sub>A simple way to keep track of where the money goes.</sub>
  <br><br>
  Built with ❤️ by <b>Divyansh Sood</b>
</p>
