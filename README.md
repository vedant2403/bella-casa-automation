# Bella Casa · Restaurant Automation System

Full-stack Next.js + TypeScript + SQLite (`node:sqlite`) restaurant automation platform turning table QR scans into captured guests, 14-day unique reward codes, AI allergen-aware menu ordering, Google reviews, automated birthday/expiry reminders, loyalty points, and friend referrals.

## Features

- **Guest QR Flow (`/table/[tableId]`)**
  - Welcome Offer Gate (*"A Gift Before You Order"*)
  - 4-field capture (Name, Phone, Email, Birthday) & unique 14-day reward code (`MJ-7K2Q`)
  - AI Chat Menu with allergen/dietary Q&A, top-pick recommendations, and live ordering
  - Post-meal 5-star feedback & Google review prompt (1–3 stars routed privately)
  - Loyalty points pass & shareable *Bring a Friend* referral links
- **Owner & Staff Dashboard (`/admin`)**
  - Printable/downloadable SVG Table QR generator
  - Staff reward code redemption terminal (`+50` loyalty points + automatic referral SMS)
  - Automation Engine & `+7 Days` clock simulator for birthday & expiring-reward texts
  - Guest CRM, live orders, reviews, and menu/allergen editor
- **Simulated Guest SMS Inbox (`/inbox`)**
  - Inspect welcome rewards, 7-day birthday gifts, Day-7 unredeemed reminders, and referral cards

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Optional External Integrations

Copy `.env.example` to `.env.local` if you want to connect live LLMs or Twilio SMS (works completely locally without any keys):

- `GEMINI_API_KEY` or `OPENAI_API_KEY` for live LLM responses on the AI Menu
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` for live SMS dispatch
