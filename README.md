# EventCraft — Event Management & Registration Platform

**EventCraft** is a full-stack **MERN + TypeScript** monorepo platform that enables organizations to design branded event landing pages, manage free and paid (Razorpay) ticket tiers with atomic seat allocation, collect custom attendee registrations with OTP verification, issue scannable QR confirmation passes, operate an organization-level CRM, run opt-in email campaigns, and interact with a multilingual AI assistant.

---

## Table of Contents

- [Architecture & Monorepo Structure](#architecture--monorepo-structure)
- [Core Features](#core-features)
- [Registration & Payment Flow](#registration--payment-flow)
- [Tech Stack](#tech-stack)
- [Database Models](#database-models)
- [API Endpoints Reference](#api-endpoints-reference)
- [Frontend Routes](#frontend-routes)
- [Getting Started (Local Setup)](#getting-started-local-setup)
- [Environment Variables](#environment-variables)
- [Scripts & Production Build](#scripts--production-build)
- [Security & Data Protection](#security--data-protection)

---

## Architecture & Monorepo Structure

EventCraft uses **npm workspaces** to share types and Zod validation schemas seamlessly between the React frontend and Express backend.

```mermaid
flowchart LR
    Client["Client (@ems/client)<br/>React 18 + Vite + Tailwind + TanStack Query"] -->|"/api/* (Cookie JWT)"| Server["Server (@ems/server)<br/>Express + TypeScript + Mongoose"]
    Shared["Shared (@ems/shared)<br/>TypeScript DTOs + Zod Schemas"] -.->|"Consumed by"| Client
    Shared -.->|"Consumed by"| Server

    Server --> Mongo["MongoDB Atlas<br/>(9 Mongoose Models)"]
    Server --> Cloudinary["Cloudinary<br/>(Org Logos & Event Media)"]
    Server --> Resend["Resend<br/>(OTPs, Confirmations & Campaigns)"]
    Server --> Razorpay["Razorpay API<br/>(Paid Ticket Orders & Capture Check)"]
    Server --> Nvidia["NVIDIA NIM API<br/>(AI Chatbot & Tool Calling)"]
```

### Workspace Breakdown

- **`shared/` (`@ems/shared`)**: Single source of truth for TypeScript DTOs, Zod validation schemas, dynamic registration schema builder (`buildDynamicRegistrationSchema`), and registration availability evaluator (`getRegistrationAvailability`).
- **`server/` (`@ems/server`)**: Express REST API, Mongoose models, JWT `httpOnly` cookie authentication, OTP verification pipeline, Cloudinary streaming uploads, Resend transactional & campaign emails, Razorpay order/signature verification, NVIDIA NIM chatbot backend, CSV exporters, and Admin RBAC.
- **`client/` (`@ems/client`)**: React 18 SPA built with Vite, Tailwind CSS, TanStack Query, React Hook Form + Zod, Zustand stores, Recharts analytics, client-side QR pass generation, Razorpay Checkout integration, and an interactive voice-enabled AI chatbot widget.

### Directory Tree

```text
Event Management System/
├── package.json                 # Root npm workspace scripts (dev, build, start, typecheck)
├── shared/
│   └── src/
│       ├── index.ts             # Shared barrel exports, pagination & Cloudinary URL helper
│       ├── auth.schema.ts       # Signup, OTP, password reset, login & org profile schemas
│       ├── event.schema.ts      # Event CRUD, status & wizard schemas
│       ├── ticket.schema.ts     # Ticket tiers, registration windows & availability logic
│       ├── form.schema.ts       # 9 field types, presets & dynamic Zod schema builder
│       ├── landing.schema.ts    # Classic/Modern templates, theme & 7 section schemas
│       ├── registration.schema.ts # Public booking, payment order & analytics DTOs
│       ├── crm.schema.ts        # Contacts CRM, statuses, tags, notes & history DTOs
│       ├── campaign.schema.ts   # Email campaign creation, audience & unsubscribe schemas
│       ├── chatbot.schema.ts    # Chatbot learning note schemas
│       ├── dashboard.schema.ts  # Organizer dashboard overview DTOs
│       └── admin.schema.ts      # Platform admin oversight schemas
├── server/
│   ├── .env.example             # Sample backend environment variables
│   └── src/
│       ├── server.ts            # DB connection, Express startup & graceful shutdown
│       ├── app.ts               # Security middleware, API routing & prod static serving
│       ├── config/              # Env Zod validator (env.ts), MongoDB (db.ts), Cloudinary
│       ├── models/              # Organization, Event, TicketCategory, Registration,
│       │                        # PaymentAttempt, Contact, EmailCampaign, EmailOtp, ChatbotKnowledge
│       ├── routes/              # auth, events, contacts, campaigns, dashboard, public, admin, health
│       ├── controllers/         # Request handlers for all domain modules
│       ├── chatbot/             # NVIDIA NIM service, 16 organizer/public tools & routes
│       ├── middleware/          # requireAuth, requireAdmin, rateLimiter, upload, validate, errorHandler
│       ├── services/            # otp, mailer, crm upsert, slug generator, campaignUnsubscribe
│       ├── utils/               # jwt, csv (formula-safe), date (IST helpers), eventDate, regex
│       ├── scripts/             # makeAdmin.ts & seedAdmin.ts CLI admin management scripts
└── client/
    ├── .env.example             # Optional VITE_API_URL for split-origin deployments
    ├── public/vendor/lekhani/   # Offline Romanized Hinglish -> Devanagari speech transliterator
    └── src/
        ├── App.tsx              # QueryClient, BrowserRouter, ErrorBoundary, ChatbotWidget & Toast
        ├── routes/AppRoutes.tsx # Public, GuestOnly, Protected & Admin route definitions
        ├── pages/               # 18 lazy-loaded pages (Home, Auth, Wizard, Detail, CRM, Campaigns, Admin, Public)
        ├── components/          # Wizard steps, Landing renderer, Dynamic form, QR pass, Charts, ChatbotWidget
        ├── hooks/               # TanStack Query hooks per domain
        ├── stores/              # Zustand state (authStore, wizardStore, formBuilderStore, landingBuilderStore, uiStore)
        └── lib/                 # Axios API client, QueryClient & IST date formatters
```

---

## Core Features

### 1. Organization Auth, OTP Verification & Profile
- **OTP-Verified Signup**: Multi-step signup sends a 6-digit verification code (`POST /api/auth/signup/send-otp`), verifies it, hashes passwords with `bcryptjs` (cost 12), optionally uploads an organization logo to Cloudinary, and sets a 7-day `httpOnly` JWT cookie (`ems_token`).
- **Password Recovery**: Forgot-password flow (`/forgot-password`) with OTP issuance, OTP verification, and password reset that clears active sessions.
- **Organization Settings (`/dashboard/profile`)**: Update organization name, phone, description, and logo.

### 2. 6-Step Event Builder Wizard & Landing Page Studio
Organizers build events in a guided 6-step workflow (`/dashboard/events/new` and `/dashboard/events/:id/wizard`):
1. **Basic Details**: Name, auto-generated unique URL slug, description, category (`Conference`, `Workshop`, `Hackathon`, `Webinar`, `Meetup`, `Cultural`, `Sports`, `Other`), date, IST start/end times, mode (`online` / `offline`), venue/online link, and organizer contact info.
2. **Media**: Upload event banner and logo images to Cloudinary (JPG/PNG/WebP up to 2 MB).
3. **Tickets & Dates**: Configure free (`price: 0`) or paid INR ticket tiers (`TicketCategory`), per-tier seat capacity, optional global `maxRegistrations` cap, and `registrationStart` / `registrationEnd` windows.
4. **Form**: Customize the dynamic registration form. Includes 3 locked required fields (`full_name`, `email`, `phone`), quick presets (College, Course/Branch, Year, Company, Designation, Age, Gender, Address), and 9 supported field types (`text`, `textarea`, `email`, `phone`, `number`, `dropdown`, `radio`, `checkbox`, `date`) with ordering and validation constraints.
5. **Landing Page**: Choose **Classic** or **Modern** layout, 6-digit hex `primaryColor` and `bgColor`, font family (`Inter`, `Plus Jakarta Sans`, `Space Grotesk`, `Playfair Display`), hero copy, highlights, and 7 toggleable/reorderable sections (`about`, `schedule`, `speakers`, `sponsors`, `venue`, `faqs`, `contact`), with live preview (`/dashboard/events/:id/preview`).
6. **Review & Publish**: Publish, unpublish, cancel, or toggle `registrationsClosed`. Publishing requires at least one configured ticket category.

### 3. Public Event Discovery, Paid Ticketing & QR Passes
- **Public Event Pages (`/event/:slug`)**: Displays themed landing sections, live ticket availability (`getRegistrationAvailability`), and dynamic registration forms validated via `buildDynamicRegistrationSchema`.
- **OTP-Protected Registration**: Sends a 6-digit email OTP before claiming free tickets or initiating paid checkouts, and enforces one registration per `(eventId, email)`.
- **Razorpay Paid Tickets**: Supports multi-seat selection (1–10 seats) on paid tiers, idempotent `PaymentAttempt` tracking, server-side Razorpay order creation, HMAC-SHA256 signature verification, and Razorpay capture status verification before claiming seats.
- **Atomic Seat Allocation**: Claims seats atomically via `TicketCategory.findOneAndUpdate` with `$expr` capacity checks, verifies event-wide `maxRegistrations`, and automatically rolls back seats if registration fails.
- **Confirmation & QR Pass (`/event/:slug/confirmation/:registrationId`)**: Issues a unique `REG-XXXXXXXX` code, renders a scannable downloadable PNG QR pass (`qrcode`), and dispatches an HTML confirmation email via Resend.

### 4. Event Detail Dashboard & Analytics
- **Live Metrics (`/dashboard/events/:id`)**: Tracks total registrations, capacity, remaining seats, fill-rate percentage, and today's registrations (IST).
- **Interactive Charts (Recharts)**: Ticket category distribution and 14-day daily IST signup trends.
- **Attendee Management & CSV Export**: Searchable/filterable/paginated attendee table, modal view of custom form responses, and formula-safe UTF-8 BOM CSV downloads.

### 5. Organization CRM & Consent-Based Email Campaigns
- **Contacts CRM (`/dashboard/contacts`)**: Automatically creates or updates CRM contacts on every event registration (`upsertContactFromRegistration`), incrementing `eventsCount` and linking cross-event registration history. Organizers can add manual leads, manage pipeline statuses (`lead`, `registered`, `attended`, `vip`, `inactive`), assign deduplicated tags, record timestamped notes, toggle marketing consent, and export contacts to CSV.
- **Email Campaigns (`/dashboard/campaigns`)**: Segment opted-in contacts (`emailMarketingConsent: true`) by status and tag, save campaign drafts, and send batches of 5 emails (up to 100 recipients per campaign) via Resend with HMAC-signed unsubscribe links (`/unsubscribe?token=...`).

### 6. Multilingual AI Chatbot & Knowledge Base Learning
- **Floating Assistant (`ChatbotWidget`)**: Powered by **NVIDIA NIM** (`nvidia/nemotron-3.5-bolt-e4b` by default) with server-side tool execution and **3-tier Role-Based Access Control (RBAC)** verified from MongoDB on every request:
  - **Guest (`!org`)**: Can ONLY search published events (`find_public_events`) and book public tickets. Strictly blocked from organizer/admin mutations or private data access.
  - **Organizer (`role: "org"`)**: Can manage only their own organization's events, ticket tiers, registration settings, dashboard metrics, CRM contacts/notes, and campaign drafts. Blocked from cross-organization and admin actions.
  - **Site Manager Admin (`role: "admin"`)**: Strictly a single Site Manager admin account on the platform, with full tools to view platform overview stats, inspect registered organizations and their event counts, create organizer accounts, update/delete organizations (with two-step confirmation), list/moderate/delete any platform event, and inspect registrations.
- **Multilingual & Voice Support**: Understands and replies in **English**, **Hindi (Devanagari)**, and **Romanized Hinglish**. Supports browser Speech-to-Text (`SpeechRecognition`) and Text-to-Speech (`speechSynthesis` enhanced with offline Lekhani Hinglish-to-Devanagari transliteration for `hi-IN` voices).
- **Chatbot Learning (`/dashboard/chatbot-learning`)**: Automatically captures visible page headings and control labels (excluding passwords and form inputs) for context, and lets organizers save up to 100 organization-specific Q&A notes via the in-chat **Teach** button or Learning page.

### 7. Platform Admin & Site Manager (`/site-manager`)
- **Dedicated Site Manager Portal (`/site-manager`)** & **Dashboard Admin Panel (`/dashboard/admin`)**: Protected on the backend by `POST /api/admin/login` (enforcing `role === "admin"` before issuing cookies) and `requireAuth` + `requireAdmin` middleware.
- **Full Organizer CRUD & Event Counts**: View all registered organizations with their total/published event counts, registration counts, and CRM counts; inspect an organization's created events; create new organizer accounts (`role: "org"`, enforcing a single Site Manager admin); edit, activate/deactivate, or cascade-delete organizations; moderate or delete platform events; and browse attendee registrations.

---

## Registration & Payment Flow

```mermaid
sequenceDiagram
    actor Attendee
    participant UI as PublicEventPage / Chatbot
    participant API as Express Server
    participant DB as MongoDB
    participant RZP as Razorpay API
    participant Mail as Resend Mailer

    Attendee->>UI: Fill dynamic form & select ticket tier
    UI->>API: POST /api/public/events/:slug/send-otp
    API->>DB: Validate availability, dynamic schema & duplicate email
    API->>Mail: Send 6-digit OTP (10 min TTL)
    Attendee->>UI: Enter 6-digit OTP

    alt Paid Ticket (price > 0)
        UI->>API: POST /api/public/events/:slug/payment-order (with idempotencyKey + OTP)
        API->>DB: Verify & consume OTP, create PaymentAttempt
        API->>RZP: POST /v1/orders
        RZP-->>API: orderId
        API-->>UI: orderId, amount, keyId
        UI->>Attendee: Open Razorpay Checkout Modal
        Attendee-->>UI: Payment authorized (paymentId, signature)
        UI->>API: POST /api/public/events/:slug/register (payment proof)
        API->>API: Verify HMAC-SHA256 signature (timingSafeEqual)
        API->>RZP: GET /v1/payments/:id (verify status === "captured")
    else Free Ticket (price === 0)
        UI->>API: POST /api/public/events/:slug/register (with OTP)
        API->>DB: Verify & consume OTP
    end

    API->>DB: Atomic TicketCategory.findOneAndUpdate ($inc registeredCount)
    API->>DB: Create Registration (REG-XXXXXXXX) & upsert CRM Contact
    API->>Mail: Send HTML registration confirmation email
    API-->>UI: RegistrationConfirmationDto
    UI-->>Attendee: Confirmation Page + Downloadable QR Pass
```

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite 6, Tailwind CSS 3, Radix UI (`label`, `slot`), Lucide Icons, TanStack Query v5, React Hook Form + Zod, Zustand v5, React Router DOM v6, Recharts, `qrcode`, `react-colorful`, `react-toastify` |
| **Backend** | Node.js (`>=20`), Express 4, TypeScript (`tsx` in dev), Mongoose 8, JWT (`jsonwebtoken`), `bcryptjs`, Multer 2, Helmet, CORS, `express-rate-limit`, `nanoid`, `slugify` |
| **Shared** | TypeScript, Zod (`@ems/shared` workspace package) |
| **Database** | MongoDB / MongoDB Atlas |
| **Media Storage** | Cloudinary (`cloudinary` v2 streaming uploads) |
| **Email Delivery** | Resend (`resend` v6, with console fallback when `RESEND_API_KEY` is unset in dev) |
| **Payments** | Razorpay REST Orders/Payments API + Checkout.js |
| **AI Assistant** | NVIDIA NIM Chat Completions API (`nvidia/nemotron-3.5-bolt-e4b`) + Web Speech API + Lekhani transliterator |

---

## Database Models

All models live in `server/src/models/`:

| Model | Purpose | Key Indexes & Constraints |
| :--- | :--- | :--- |
| `Organization` | Organizer and platform admin accounts | Unique `email`; `role` (`org` \| `admin`); `passwordHash` (`select: false`) |
| `Event` | Event metadata, registration windows, landing config, and `formFields` | Unique `slug`, indexed `orgId`; `status` (`draft`, `published`, `unpublished`, `cancelled`) |
| `TicketCategory` | Free/paid ticket tiers per event (`price`, `quantity`, `registeredCount`) | Indexed `eventId`; atomic `$inc` guards against overbooking |
| `Registration` | Attendee submissions, `REG-XXXXXXXX` code, `quantity`, and dynamic `data` | Unique `registrationId`; compound unique index `{ eventId, email }` |
| `PaymentAttempt` | Idempotent Razorpay checkout sessions & SHA-256 request binding | Unique `idempotencyKey`, sparse unique `razorpayOrderId`; checkout attempts expire after 24 hours, refund cases are retained |
| `Contact` | Organization-scoped CRM leads/attendees, tags, notes & marketing consent | Compound unique index `{ orgId, email }`; indexed `emailMarketingConsent` |
| `EmailCampaign` | Draft and sent marketing campaigns with delivery counts | Indexed `orgId`; `status` (`draft`, `sending`, `sent`, `partial`, `failed`) |
| `EmailOtp` | Hashed 6-digit OTP codes for `signup`, `forgot_password`, `event_registration` | Unique `{ email, purpose, scopeKey }`; automatic MongoDB TTL on `expiresAt` |
| `ChatbotKnowledge` | Organization-approved Q&A pairs for chatbot context (max 100 per org) | Compound index `{ orgId, updatedAt: -1 }` |

---

## API Endpoints Reference

All API routes are mounted under `/api` in `server/src/app.ts` and return a uniform `ApiResponse<T>` JSON envelope (`{ success, data?, error?, details? }`).

| Group | Base Path | Key Endpoints | Auth |
| :--- | :--- | :--- | :--- |
| **Health** | `/api/health` | `GET /` (readiness & DB connection state) | Public |
| **Auth** | `/api/auth` | `POST /signup/send-otp`, `POST /signup`, `POST /login`, `POST /logout`, `POST /forgot-password`, `POST /verify-reset-otp`, `POST /reset-password`, `GET /me`, `PATCH /profile` | Public / `requireAuth` |
| **Dashboard** | `/api/dashboard` | `GET /stats` (org totals, upcoming events & recent registrations) | `requireAuth` |
| **Events** | `/api/events` | `GET /`, `POST /`, `GET /:id`, `PATCH /:id`, `DELETE /:id`, `POST /:id/media`, `PATCH /:id/status`, `PATCH /:id/form-fields`, `PATCH /:id/landing-page` | `requireAuth` |
| **Tickets** | `/api/events/:id` | `GET /tickets`, `POST /tickets`, `PATCH /tickets/:ticketId`, `DELETE /tickets/:ticketId`, `PATCH /registration-settings` | `requireAuth` |
| **Registrations** | `/api/events/:id` | `GET /analytics`, `GET /registrations`, `GET /registrations/export` (CSV) | `requireAuth` |
| **CRM Contacts** | `/api/contacts` | `GET /`, `GET /export` (CSV), `POST /`, `GET /:id`, `PATCH /:id`, `DELETE /:id`, `POST /:id/notes`, `DELETE /:id/notes/:noteId` | `requireAuth` |
| **Campaigns** | `/api/campaigns` | `GET /`, `GET /audience`, `POST /`, `POST /:id/send` | `requireAuth` |
| **Chatbot** | `/api/chatbot` | `POST /chat` (`optionalOrgAuth`), `GET /knowledge`, `POST /knowledge`, `DELETE /knowledge/:id` | Optional / `requireAuth` |
| **Public** | `/api/public` | `GET /events/search`, `GET /events/:slug`, `POST /events/:slug/send-otp`, `POST /events/:slug/payment-order`, `POST /events/:slug/register`, `GET /events/:slug/registrations/:registrationId`, `POST /campaigns/unsubscribe` | Public |
| **Admin** | `/api/admin` | `POST /login`, `GET /overview`, `GET /organizations`, `GET /organizations/:id`, `POST /organizations`, `PATCH /organizations/:id`, `PATCH /organizations/:id/status`, `DELETE /organizations/:id`, `GET /events`, `PATCH /events/:id/status`, `DELETE /events/:id`, `GET /registrations` | Public (`/login` admin-only) / `requireAuth` + `requireAdmin` |

---

## Frontend Routes

Defined in `client/src/routes/AppRoutes.tsx`:

| Access | Path | Page |
| :--- | :--- | :--- |
| **Public** | `/` | `HomePage` (Platform landing page) |
| **Public** | `/event/:slug` | `PublicEventPage` (Branded event page + registration + Razorpay) |
| **Public** | `/event/:slug/confirmation/:registrationId` | `RegistrationConfirmationPage` (Ticket summary + QR pass) |
| **Public** | `/unsubscribe` | `UnsubscribePage` (Campaign email opt-out confirmation) |
| **Public** | `/forgot-password` | `ForgotPasswordPage` (OTP password recovery) |
| **Guest Only** | `/login`, `/signup` | `LoginPage`, `SignupPage` |
| **Protected** | `/dashboard` | `DashboardPage` (Overview metrics & recent activity) |
| **Protected** | `/dashboard/events` | `EventsPage` (Event list, search, status filter) |
| **Protected** | `/dashboard/events/new`, `/dashboard/events/:id/wizard` | `EventWizardPage` (6-step event builder) |
| **Protected** | `/dashboard/events/:id` | `EventDetailPage` (Analytics, charts, attendees & CSV export) |
| **Protected** | `/dashboard/events/:id/preview` | `EventPreviewPage` (Full-screen landing page preview) |
| **Protected** | `/dashboard/contacts` | `ContactsPage` (Organization CRM & drawer) |
| **Protected** | `/dashboard/campaigns` | `CampaignsPage` (Opt-in campaign composer & delivery logs) |
| **Protected** | `/dashboard/chatbot-learning` | `ChatbotLearningPage` (Manage chatbot Q&A knowledge notes) |
| **Protected** | `/dashboard/profile` | `OrganizationProfilePage` (Org details & logo settings) |
| **Admin Only** | `/site-manager`, `/dashboard/admin` | `SiteManagerPage` (Dedicated Admin Sign-In & Site Manager Console), `AdminDashboardPage` |

---

## Getting Started (Local Setup)

### Prerequisites
- **Node.js `>= 20.0.0`** and **npm**
- **MongoDB / MongoDB Atlas** connection string
- Optional service accounts for full functionality in development (required in production): **Cloudinary**, **Resend**, **Razorpay (Test Mode)**, and **NVIDIA NIM**

### 1. Install Dependencies
Run from the repository root to install all workspace dependencies (`shared`, `server`, `client`):

```bash
npm install
```

### 2. Configure Environment Files
Copy `server/.env.example` to `server/.env` and fill in your credentials:

```bash
cp server/.env.example server/.env
```

*(Optional)* Copy `client/.env.example` to `client/.env` only if deploying the frontend and backend on separate origins. In local development, leave it unset so Vite automatically proxies `/api/*` to `http://localhost:5000`.

### 3. Run the Development Servers

```bash
npm run dev
```

- **Frontend (Vite)**: `http://localhost:5173`
- **Backend (Express + `tsx watch`)**: `http://localhost:5000`
- **Health Check**: `http://localhost:5000/api/health`

### 4. Seed or Promote a Platform Admin
Create or update a Site Manager admin account directly in MongoDB (or promote an existing organization):

```bash
# Create or update an admin account
npm run admin:seed --workspace=server -- --email=admin@example.com --password=YourStrongPassword

# Or promote an already registered organization
npm run admin:promote --workspace=server -- your-org-email@example.com
```

---

## Environment Variables

Validated at startup by `server/src/config/env.ts` using Zod.

### Server (`server/.env`)

| Variable | Default | Production Requirement | Purpose |
| :--- | :--- | :--- | :--- |
| `NODE_ENV` | `development` | `production` | Runtime mode (`development` \| `test` \| `production`) |
| `PORT` | `5000` | Required / platform port | HTTP server port |
| `CLIENT_URL` | `http://localhost:5173` | Public `https://` origin (no path/query) | Primary CORS origin & campaign unsubscribe base URL |
| `CORS_ALLOWED_ORIGINS` | `""` | Optional comma-separated HTTPS origins | Additional CORS origins (e.g., custom domain + Vercel URL) |
| `TRUST_PROXY_HOPS` | `0` (`1` on Render) | Set to trusted proxy hop count | Express proxy trust setting used for client IP and secure request handling |
| `COOKIE_SAME_SITE` | `auto` | `auto` (`none` cross-site, `lax` same-site) | Auth cookie `SameSite` policy (`auto` \| `lax` \| `strict` \| `none`) |
| `MONGODB_URI` | `""` | **Required** | MongoDB / MongoDB Atlas connection URI |
| `JWT_SECRET` | `""` | **Required (`>= 32` chars)** | Signs `ems_token` cookies & campaign unsubscribe HMAC tokens |
| `CLOUDINARY_CLOUD_NAME` | `""` | **Required with both other Cloudinary values** | Cloudinary cloud name for logo/banner uploads |
| `CLOUDINARY_API_KEY` | `""` | **Required with both other Cloudinary values** | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | `""` | **Required with both other Cloudinary values** | Cloudinary API secret |
| `RESEND_API_KEY` | `""` | **Required real `re_` key** | Sends OTPs, confirmations & campaigns (console fallback is development-only) |
| `EMAIL_FROM` | `onboarding@resend.dev` | **Verified domain email** | Transactional email sender address |
| `CAMPAIGN_EMAIL_FROM` | `""` | **Required (valid email)** | Verified sender address for marketing campaigns |
| `RAZORPAY_KEY_ID` | `""` | **Live key ID required with secret** | Razorpay API key ID (`rzp_test_...` locally; `rzp_live_...` in production unless test mode enabled) |
| `RAZORPAY_KEY_SECRET` | `""` | **Required with key ID** | Razorpay secret key (server-side only; never expose to client) |
| `RAZORPAY_ALLOW_TEST_IN_PRODUCTION` | `false` | `false` (`true` for staging/test payments) | Allows `rzp_test_` credentials when `NODE_ENV=production` |
| `NVIDIA_API_KEY` | `""` | **Required real NVIDIA key** | NVIDIA NIM API key for the chatbot; server only |
| `NVIDIA_MODEL` | `nvidia/nemotron-3.5-bolt-e4b` | Non-empty model ID | NVIDIA NIM model identifier |

### Client (`client/.env`)

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `VITE_API_URL` | `/api` | Backend API base URL when frontend and backend are hosted on separate domains |

---

## Scripts & Production Build

Run from the root directory:

```bash
# Start server and client concurrently in development
npm run dev

# Typecheck all three workspaces (shared, server, client)
npm run typecheck

# Build shared -> client bundle (client/dist) -> server bundle (server/dist)
npm run build

# Start production server (serves API and static client/dist when NODE_ENV=production)
npm start
```

> **Production Note**: When `NODE_ENV=production` and `client/dist` exists, Express automatically serves the built React SPA and handles client-side fallback routing (`app.get("*")` in `server/src/app.ts`).

### Production release checklist

1. Deploy on Node.js 20 or later and set `NODE_ENV=production` before startup. The server refuses to start when required production credentials are missing or still look like example values.
2. Set MongoDB, a unique random `JWT_SECRET` (at least 32 characters), Resend, Cloudinary, NVIDIA, and live Razorpay credentials in the hosting provider's secret manager. Use verified sender addresses for both mail sender variables. Never add real secrets to `.env.example`, client variables, or source control.
3. Set `CLIENT_URL` to the exact public HTTPS origin. Set `TRUST_PROXY_HOPS` to the actual number of trusted reverse proxies in front of Express; keep it `0` when clients connect directly.
4. Build and deploy the client and server together (`npm run build`, then `npm start`) or configure `VITE_API_URL` and CORS for a separately hosted client. Verify `/api/health` reports `status: "ok"` and `database: "connected"` after deployment.
5. Enable MongoDB backups and alerting, and monitor provider delivery/payment failures. A captured payment that cannot claim a seat is marked `refund_required`; it needs organizer reconciliation and is not automatically refunded.
6. Before deploying the payment-attempt TTL change to an existing database, drop the legacy TTL index once in MongoDB (`db.paymentattempts.dropIndex("createdAt_1")`). The app creates a new `expiresAt` TTL index so unresolved refund records are retained.

Built-in rate limiters use in-memory storage, so their counters are per process and reset on restart. For multiple server replicas, configure a shared rate-limit store before relying on global abuse limits.

### Split Deployment (Vercel Frontend + Render Backend)

1. **Backend on Render (Web Service)**:
   - **Root Directory**: Leave blank (repo root — required for npm workspaces `@ems/shared`).
   - **Build Command**: `npm ci --include=dev && npm run build --workspace=shared && npm run build --workspace=server`
   - **Start Command**: `npm run start --workspace=server`
   - **Health Check Path**: `/api/health`
   - Set `NODE_ENV=production`, `CLIENT_URL=https://<your-frontend>.vercel.app`, `TRUST_PROXY_HOPS=1`, and all required secrets. Keep `COOKIE_SAME_SITE=auto` (automatically sets `SameSite=None; Secure` when `RENDER_EXTERNAL_URL` differs from `CLIENT_URL`). If using test Razorpay keys (`rzp_test_`), also set `RAZORPAY_ALLOW_TEST_IN_PRODUCTION=true`.
   - Allow Render's outbound traffic in MongoDB Atlas Network Access (`0.0.0.0/0` for dynamic IPs).
2. **Frontend on Vercel**:
   - **Root Directory**: Leave blank (repo root); `vercel.json` installs workspaces (`npm ci --include=dev`), runs `npm run build --workspace=client`, serves `client/dist`, and handles React Router SPA rewrites.
   - Set `VITE_API_URL=https://<your-backend>.onrender.com/api`.

---

## Security & Data Protection

- **Authentication & Passwords**: Passwords are hashed with `bcryptjs` (cost 12). Auth JWTs are stored in `httpOnly` cookies (`secure: true` in production; `sameSite: "lax"` same-origin or `sameSite: "none"` for cross-origin production deploys via `COOKIE_SAME_SITE=auto`) with a 7-day expiry.
- **OTP Safeguards**: 6-digit OTPs (`crypto.randomInt`) are bcrypt-hashed in MongoDB with a 10-minute TTL, 60-second resend cooldown, and a 5-attempt lockout threshold.
- **Multi-Tenant Isolation & RBAC**: Every organizer query and mutation is strictly scoped by `req.org._id`, while `/api/admin/*` routes enforce `requireAdmin`. Chatbot tools enforce the same organization isolation and require explicit user intent for mutations.
- **Tiered Rate Limiting**:
  - General API (`/api/*`): 300 req / 15 min
  - Auth endpoints (`/signup`, `/login`): 25 req / 15 min
  - OTP send: 10 req / 15 min | OTP verify: 20 req / 15 min
  - Public reads: 120 req / 15 min | Public registration/payment: 20 req / 15 min
  - Chatbot (`/api/chatbot/*`): 12 req / 60 sec per organization or IP
- **Payment Integrity**: Paid orders bind registration payload, amount, and ticket ID via SHA-256 `requestHash` and `idempotencyKey`, verify Razorpay HMAC-SHA256 signatures with `crypto.timingSafeEqual`, and confirm `captured` payment status directly with Razorpay before seat allocation.
- **Injection & Export Safety**: Transactional and campaign emails escape user input (`escapeHtml`). All CSV exports prepend UTF-8 BOM (`\uFEFF`) and neutralize spreadsheet formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) with a leading `'`.
- **Upload Validation**: Multer memory storage limits image uploads to **2 MB** and restricts MIME types to `image/jpeg`, `image/jpg`, `image/png`, and `image/webp`.
- **Campaign Compliance**: Marketing emails only target contacts with `emailMarketingConsent: true` and embed HMAC-SHA256 signed one-click unsubscribe links verified via `crypto.timingSafeEqual`.
- **Runtime Protections**: Helmet security headers with a Content Security Policy, bounded JSON/form request sizes, hidden Express fingerprint, generic production errors, bounded provider requests, and a database-aware readiness endpoint.
- **Operational Limit**: Rate-limit counters are per server process until a shared store is configured; production deployments with multiple replicas should use one.
