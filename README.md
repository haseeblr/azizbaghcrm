# Ghar / Flat 6 Cleaners 🏠

A simple web app for managing **flat cleaning rotations, kitchen members, cleaning history, and flatmate administration**.
🌐 **Live App:** [Ghar](https://azizbaghcrm.netlify.app/)

The project is designed for a shared flat where cleaning responsibilities rotate between flatmates.

## ✨ Features

**Cleaning**
- 🧹 Who's on duty now, "Mark as cleaned", and a WhatsApp reminder
- 🔔 Phone notifications for whoever is on cleaning duty (installable app, see below)
- 🔁 Swap a turn, or mark yourself away
- 📸 Optional before/after photos
- 📅 Schedule and 📜 history with a per-person count

**Kitchen** (kitchen members only)
- 🛒 Weekly grocery owner rotation and a shared grocery list
- 🍳 Tomorrow's food, sent to the maid on WhatsApp in one tap

**Admin**
- 👥 Add flatmates, manage logins, choose who cleans and who is in the kitchen
- ⚙️ Rotation settings, app name, cleaning tasks
- 📝 Activity log

## 🛠️ Tech Stack

- HTML5
- CSS3
- Vanilla JavaScript
- Supabase
- Browser Local Storage

No frontend framework or build step is required.

## 📁 Project Structure

```text
ghar-flatmate-cleaners/
├── index.html
├── security_upgrade_v3.sql
├── README.md
├── robots.txt
└── .gitignore
```

## 🚀 Run Locally

Because this is a static web application, you can run it with any static HTTP server.

### Option 1 — VS Code Live Server

Open the project in VS Code and run `index.html` using the Live Server extension.

### Option 2 — Python

From the project directory:

```bash
python -m http.server 8000
```

Then open:

```text
http://localhost:8000
```

### Option 3 — Node.js

If you have a static server available:

```bash
npx serve .
```

## ☁️ Supabase Setup

The application can use Supabase for shared data and server-side admin operations.

1. Create a Supabase project.
2. Open the Supabase SQL Editor.
3. Run:

```text
security_upgrade_v3.sql
admin_password_only.sql
admin_tools.sql
```

4. Configure the Supabase project credentials in `index.html` if required.
5. Open the application through a local/static web server.

> **Security:** Never put a Supabase `service_role` key or other private credentials in frontend code or commit them to GitHub. Only use credentials intended for browser/client-side access.

## 👤 Admin Features

Administrators can manage flatmates from the Admin section, including adding new flatmates.

New flatmates are added to the flatmate list and can subsequently be managed through the existing application UI.

From the Admin tab, administrators can run everything without code or SQL:

- **Reshuffle schedule:** set a new order for cleaning or the kitchen, preview it and apply it to all upcoming turns. New turns keep following that order.
- **Flatmates:** take someone off cleaning or the kitchen, rename them, or mark them as moved out (their login is deleted, their history stays).
- **Users:** edit a username or linked flatmate.

Anyone can mark themselves away from their own turn: the next person covers, and they do the turn straight after as their makeup. Admins can do this for anyone. A past turn counts as done even if nobody marked it.

Only admin accounts have passwords. Flatmates sign in with their username alone, so anyone who knows a username can sign in as that flatmate. Making someone an admin requires setting a password for them.

## 🔔 Cleaning Reminders (phone notifications)

Whoever is on **cleaning** duty gets a notification on their phone. The kitchen rota never sends any. Times are India time:

| When | Who | Says |
| --- | --- | --- |
| 8 PM, the evening before a turn | the person on that turn | 🧹 You're on cleaning from tomorrow (+ dates and tasks) |
| 9 AM, first day | the person on duty | 🧹 Your cleaning turn starts today (+ tasks) |
| 9 AM, last day | the person on duty | ⏰ Last day of your cleaning turn |
| 8 PM, last day | the person on duty | ⏰ Cleaning not marked yet |

Reminders stop as soon as the turn is marked as cleaned. Swaps and "I'm away" are followed, so the person covering gets the reminders. Each reminder is sent once. A newer one replaces the older one on the phone.

### One-time setup

1. In the Supabase SQL editor, run `push_reminders.sql`.
2. In Netlify, go to **Site configuration → Environment variables** and add these four (scope: Functions):

   | Name | Value |
   | --- | --- |
   | `SUPABASE_URL` | same as `SUPABASE_URL` in `index.html` |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API → `service_role` secret |
   | `VAPID_PUBLIC_KEY` | must equal `VAPID_PUBLIC_KEY` in `index.html` |
   | `VAPID_PRIVATE_KEY` | the private half of that key pair (keep it secret) |

   Optional: `VAPID_SUBJECT` (defaults to the site URL) and `REMINDER_TZ` (defaults to `Asia/Kolkata`).
3. Deploy (merge to `main`). Netlify picks up `netlify/functions/` on its own, with no build step and no npm packages.

To make a new key pair, run this and put both halves in Netlify, and the public half in `index.html`. Everyone then has to turn reminders off and on again.

```bash
node -e "const k=require('crypto').generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey.export({format:'jwk'});console.log('VAPID_PUBLIC_KEY='+Buffer.concat([Buffer.from([4]),Buffer.from(k.x,'base64url'),Buffer.from(k.y,'base64url')]).toString('base64url')+'\nVAPID_PRIVATE_KEY='+k.d)"
```

### Each flatmate, once per phone

- **iPhone** (iOS 16.4 or newer): open the site in **Safari**, then tap **Share → Add to Home Screen**. Open Ghar from the home screen and **log in again**, because the home-screen app keeps its own login. On Home, tap **Turn on**, then **Send test**.
- **Android**: open the site in Chrome, tap **Turn on** on Home, then **Send test**. Installing it with **Add to Home screen** is optional.

Logging out stops that phone's reminders. To check what was sent, open Netlify → **Logs → Functions → cleaning-reminders**.

### Files

- `sw.js`: service worker. It only shows notifications and opens the app; it caches nothing, so updates are live straight away.
- `manifest.webmanifest`, `icons/`: make the site installable to the home screen.
- `netlify/functions/cleaning-reminders.mjs`: runs at 9 AM and 8 PM India time (`30 3,14 * * *` UTC).
- `netlify/functions/push-test.mjs`: the **Send test** button.
- `netlify/lib/`: reminder rules, plus Web Push built on Node's `crypto`. Run the tests with `node --test netlify/`.

## 💾 Local Mode

The application includes local storage functionality so it can be used without a Supabase backend for local/testing scenarios.

Data stored in browser Local Storage is specific to that browser/device and is not automatically shared with other users.

## 🌐 Deployment

This project can be deployed as a static website using services such as:

- GitHub Pages
- Netlify
- Vercel
- Cloudflare Pages

For a GitHub repository, simply push the project files and configure the repository's static hosting service.

## 📤 Push to GitHub

Create a new GitHub repository, then run the following commands from this folder:

```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin <YOUR_GITHUB_REPOSITORY_URL>
git push -u origin main
```

Replace `<YOUR_GITHUB_REPOSITORY_URL>` with your repository URL.

## 📌 Notes

- The UI is intentionally kept as the original Ghar / Flat 6 Cleaners interface.
- The project does not require a frontend build pipeline.
- `security_upgrade_v3.sql` contains the database/security setup required for the Supabase version.
- Do not commit private keys, passwords, tokens, or `.env` files.

## 📄 License

Add your preferred license here before publishing the project publicly.
