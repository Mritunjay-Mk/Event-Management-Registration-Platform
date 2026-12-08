# EventCraft — Event Management & Registration Platform

Full-stack MERN + TypeScript monorepo for creating branded event landing pages, managing free ticket categories with atomic seat allocation, collecting dynamic attendee registrations, issuing QR confirmation passes, and operating an organization-level attendee CRM.

## Workspace Architecture

- **`shared/` (`@ems/shared`)**: Shared TypeScript DTO interfaces and Zod validation schemas (including dynamic form schema builder & registration availability evaluator) consumed by both client and server.
- **`server/` (`@ems/server`)**: Express, TypeScript, Mongoose (MongoDB Atlas), JWT httpOnly cookie authentication, Cloudinary image upload pipeline, Resend transactional mailer (with console fallback), rate limiting, CSV exports, and Admin RBAC APIs.
- **`client/` (`@ems/client`)**: React 18, TypeScript, Vite, Tailwind CSS, TanStack Query, React Hook Form + Zod, Zustand, Recharts analytics, and client-side QR pass generation.

## Key Features

- **Organization Auth & Profile**: Signup (with logo upload), login/logout via `httpOnly` JWT cookies, organization settings & logo updates (`/dashboard/profile`).
- **6-Step Event Builder Wizard**: Basic details, banner/logo Cloudinary uploads, free ticket tiers & registration windows (IST), drag-and-order custom form builder, Classic/Modern landing page builder with live preview, and publish/unpublish/cancel controls.
- **Public Event Pages & Atomic Registration**: Rate-limited public registration validating dynamic Zod schemas, guarding duplicate `(eventId, email)` registrations (`409`), claiming seats atomically with `findOneAndUpdate`, issuing `REG-XXXXXXXX` QR passes (`/event/:slug/confirmation/:registrationId`), and sending confirmation emails via Resend.
- **Event Detail Dashboard**: Live seat counts, Recharts ticket distribution & daily IST signup trend charts, participant search/filter/pagination, form response modal, and formula-safe UTF-8 BOM CSV exports.
- **Organization CRM**: Automatic contact upsert on registration across events, manual lead entry, status pipeline (`lead`, `registered`, `attended`, `vip`, `inactive`), deduplicated tags, organizer notes, cross-event history, and CRM CSV export.
- **Platform Admin Oversight**: Role-gated (`/dashboard/admin`) dashboard for viewing platform metrics, activating/deactivating organizations, and moderating published events.

## Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `server/.env.example` to `server/.env` and fill in your credentials:

```env
NODE_ENV=development
PORT=5000
CLIENT_URL=http://localhost:5173
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/event_platform
JWT_SECRET=your-long-random-secret
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
RESEND_API_KEY=
EMAIL_FROM=onboarding@resend.dev
```

*(Optional)* Copy `client/.env.example` to `client/.env` if hosting frontend and backend on separate origins (`VITE_API_URL=https://api.yourdomain.com/api`).

### 3. Run Locally

```bash
npm run dev
```

- Client runs on `http://localhost:5173` (proxying `/api/*` -> `http://localhost:5000`).
- Server runs on `http://localhost:5000`.

### 4. Promote an Account to Platform Admin

```bash
npm run admin:promote --workspace=server -- your-org-email@example.com
```

## Verification & Production Build

```bash
# Typecheck all workspaces (shared, server, client)
npm run typecheck

# Build shared, client bundle (client/dist), and server (server/dist)
npm run build

# Start production server (serves API + client/dist when NODE_ENV=production)
npm start
```

## Security Practices

- Passwords hashed with `bcryptjs` (cost 12); auth tokens stored in `httpOnly`, `sameSite: "lax"` cookies (`secure: true` in production).
- Rate limiting enabled on authentication (`POST /api/auth/*`) and public registration (`POST /api/public/events/:slug/register`).
- Strict cross-organization ownership scoping (`orgId`) across events, tickets, registrations, and CRM contacts, plus `requireAdmin` RBAC middleware on `/api/admin/*`.
- HTML escaping in transactional confirmation emails (`escapeHtml`) and spreadsheet formula neutralization (`'` prefix on leading `=`, `+`, `-`, `@`) + UTF-8 BOM in all CSV exports.
