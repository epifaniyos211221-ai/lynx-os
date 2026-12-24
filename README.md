# Lynx OS — Lynx Agency Command Center (PWA)

Mobile-first executive Progressive Web App built for **Natanim (Nati)**, Founder of **Lynx Agency** (Jimma, Ethiopia).

## Features
- **Home (Command Center):** Live digital clock, date, next-schedule countdown with approaching (cyan) & overdue (warm gold) alerts, daily stats, quick actions, and focus queue.
- **Timeline & Tasks:** Daily schedule CRUD with timestamps, filters & Undo toast, plus multi-client **30-Day Delivery Timeline** tracker (`Days 1–3 Onboarding`, `Days 4–7 Strategy`, `Weeks 2–4 Deliver`, `Day 30 Report`).
- **Leads (CRM):** Pipeline stats, search & status filter (`New Lead`, `Contacted`, `Proposal Sent`, `Won`), one-tap Call/Telegram launch, and one-tap conversion to a 30-day delivery tracker when marked `Won`.
- **Portfolio & Vault:** Lynx Agency showcase, editable `Starter / Growth / Authority` packages, direct contact card, **6 Agency PDF Document Vault** cards (URL link or local PDF up to 1.8 MB), and a lockable **Client View / Portfolio Mode**.
- **Notes & Settings:** Auto-saving scratchpad + saved note snippets, optional **4-digit PIN lock**, 12h/24h clock toggle, Android PWA install prompt, and JSON backup/restore.

All data persists locally in your browser using `localStorage`.

## Instant Deployment

No build step required — deploy this folder directly:

- **Netlify:** Drag and drop the `lynx-os` folder into [app.netlify.com/drop](https://app.netlify.com/drop) (includes `netlify.toml`).
- **Vercel:** Run `vercel` inside `lynx-os/` or push to GitHub and import (includes `vercel.json`).

## Install on Android (Add to Home Screen)
1. Open the deployed HTTPS link in **Chrome on Android**.
2. Tap the **⋮** menu → **Install app** (or **Add to Home screen**).
3. Launch **Lynx OS** from your home screen in full-screen standalone mode with offline support.

## Contact
**Lynx Agency** · Jimma, Ethiopia  
Phone: `+251 958 841 531`  
Email: `lenxagency1@gmail.com`
