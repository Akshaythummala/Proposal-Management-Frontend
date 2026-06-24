# Proposal Management Frontend

A React single-page application for creating, sending, and tracking business proposals. Sales teams use it to build branded proposals, manage a product library, and monitor client engagement. Prospects receive secure links to view proposals, accept terms, and sign via DocuSign.

## Features

### Employee portal (authenticated)

- **Dashboard** — Search and filter proposals by status, view totals and revision history, and jump to preview, send, or analytics.
- **Create & edit proposals** — Rich-text sections (executive summary, project summary, custom sections), product showcases, investment tables, personnel, logo variations, and PDF preview. Supports revisions and auto-save.
- **Send proposals** — Generate secure client links, compose email content, dispatch via the backend, or copy a manual link for Outlook.
- **Product library** — CRUD for products with images, technical sheets, categories, and pricing.
- **Analytics** — Per-proposal engagement metrics (views, time on page, section-level tracking) synced with the backend.
- **Company settings** — Company overview, certifications, sales personnel, SDVOSB logo, EULA, terms & conditions, and proven-process assets.
- **User management** — Admin-authorized users can add employees, toggle active status, and manage admin roles.
- **Authentication** — Sign in with email/password and password reset via OTP.

### Client / prospect experience (public)

- **Secure access** — Email OTP verification before viewing a proposal.
- **Proposal viewer** — Responsive layout with section navigation, product details, and investment summary.
- **Accept & sign** — DocuSign integration for electronic signature; signed PDF download on completion.
- **Engagement tracking** — Session and section analytics recorded while prospects browse.

## Tech stack

| Layer | Technology |
|-------|------------|
| Framework | [React](https://react.dev/) 18 |
| Build tool | [Vite](https://vitejs.dev/) 5 |
| Routing | [React Router](https://reactrouter.com/) 7 |
| Rich text | [React Quill](https://github.com/zenoamaro/react-quill) |
| Icons | [Lucide React](https://lucide.dev/) |
| Linting | ESLint 9 |

## Prerequisites

- [Node.js](https://nodejs.org/) 18+ (20+ recommended)
- npm (or yarn/pnpm)
- A running **Proposal Management backend** API (this repo is frontend-only)

## Getting started

### 1. Clone the repository

```bash
git clone https://github.com/<your-org>/Proposal-Management-Frontend.git
cd Proposal-Management-Frontend
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file in the project root:

```env
VITE_API_BASE_URL=https://your-backend-api.example.com
```

`VITE_API_BASE_URL` is the base URL of the backend (no trailing slash). If omitted, the app falls back to the UAT backend configured in `src/config/api.js`.

> **Note:** Vite only exposes variables prefixed with `VITE_`. Restart the dev server after changing `.env`.

### 4. Run the development server

```bash
npm run dev
```

Open the URL shown in the terminal (typically `http://localhost:5173`).

### 5. Build for production

```bash
npm run build
```

Preview the production build locally:

```bash
npm run preview
```

## Available scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Vite dev server with hot reload |
| `npm run build` | Create an optimized production build in `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Run ESLint across the project |

## Project structure

```
src/
├── assets/              # Static images and branding assets
├── components/          # Shared UI (ProtectedRoute, ScrollToTop)
├── config/
│   └── api.js           # API base URL, endpoints, and fetch helper
├── context/
│   ├── AuthContext.jsx  # Authentication state (sessionStorage token)
│   └── ProposalsContext.jsx  # Shared proposal/product cache
├── layout/
│   └── Layout.jsx       # App shell with sidebar navigation
├── pages/
│   ├── Dashboard.jsx    # Proposal list and overview
│   ├── CreateProposal.jsx
│   ├── PreviewProposal.jsx
│   ├── SendProposal.jsx
│   ├── Products.jsx
│   ├── Analytics.jsx
│   ├── CompanySettings.jsx
│   ├── AddUser.jsx
│   ├── SignIn.jsx
│   ├── ResetPassword.jsx
│   ├── ProspectAccess.jsx   # Client OTP gate
│   ├── ProspectViewer.jsx     # Client proposal view
│   └── SignComplete.jsx       # Post-DocuSign callback
└── utils/
    ├── analytics.js     # Client-side engagement tracker
    ├── cache.js
    ├── dateUtils.js
    └── pdf.js
```

## Routes

| Path | Access | Description |
|------|--------|-------------|
| `/signin` | Public | Employee login |
| `/reset-password` | Public | Password reset (OTP flow) |
| `/dashboard` | Protected | Main proposal hub |
| `/proposals/new` | Protected | Create or edit a proposal |
| `/proposals/preview` | Protected | Internal PDF/preview |
| `/proposals/send` | Protected | Send proposal to client |
| `/products` | Protected | Product library |
| `/analytics` | Protected | Proposal engagement analytics |
| `/company` | Protected | Company branding & settings |
| `/users/add` | Protected (admin) | Employee user management |
| `/ProposalAccess` | Public | Client email verification |
| `/ProposalAccess/view` | Public | Client proposal viewer |
| `/prospectview` | Public | Alternate viewer route |
| `/signing-complete` | Public | DocuSign return / signed PDF |

## API integration

All HTTP calls go through `apiCall()` in `src/config/api.js`. The backend uses a mix of `/api`-prefixed routes and root-level endpoints; both are centralized in `API_ENDPOINTS`.

Authentication tokens are stored in `sessionStorage` (`authToken`, `authScheme`) and attached as `Authorization` headers on protected requests.

This frontend expects a compatible backend that exposes endpoints for:

- Employee auth (`/api/employee/auth/*`)
- Proposals (create, revisions, send, client access)
- Products and company settings
- Analytics (session, section, aggregated)
- DocuSign accept-and-sign flows

Point `VITE_API_BASE_URL` at your backend instance and ensure CORS allows your frontend origin.

## Deployment

1. Set `VITE_API_BASE_URL` to your production backend URL at build time.
2. Run `npm run build`.
3. Deploy the contents of `dist/` to any static host (Vercel, Netlify, S3 + CloudFront, Nginx, etc.).
4. Configure the host for SPA routing — all routes should fall back to `index.html` so client-side routing works.

## Browser support

Modern evergreen browsers (Chrome, Firefox, Safari, Edge). JavaScript must be enabled.

## License

Private / proprietary — add your license here if you plan to open-source this project.
