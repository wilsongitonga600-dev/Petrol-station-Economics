# Petrol Station Economics — Shift Reconciliation & Management

A web-based petrol station operations system designed to make shift reconciliation more accurate, traceable, and easier to manage. It replaces manual paper-based calculations with structured digital records, automatic sales and variance calculations, and reporting tools.

This repository contains **two related experiences**:

1. **Public portfolio demo** — a guest-accessible version for visitors to try the reconciliation workflows without creating an account.
2. **Official authenticated application** — the operational multi-user system for petrol station attendants and managers, with login, role-based access, dashboards, and user management.

> **Branch note:** The public demo implementation is maintained on the `demo-mode` branch. The official application remains the authenticated production-oriented version. The demo branch is separate and should not be merged into production without an intentional review.

---

## Project purpose

The purpose of this project is to digitize the daily reconciliation work carried out at petrol stations. Staff can enter pump readings and payment totals, while the application calculates litres sold, fuel sales, money collected, and any reconciliation variance.

The wider management application builds on those records to support oversight, reporting, accountability, and user administration.

### Who this project is for

- **Petrol station attendants:** recording shift readings, payments, and reconciliation results.
- **Station supervisors and managers:** reviewing shift records, identifying shortages or excesses, and monitoring station performance.
- **Administrators:** managing staff access and reviewing station-wide information.
- **Portfolio visitors and prospective employers:** exploring the public demo to understand the application's workflows and implementation.

---

## 1. Public portfolio demo

The demo is intended to let a visitor explore the reconciliation experience without registering or signing in.

### Demo capabilities

- Enter fuel pump opening and closing readings.
- Calculate litres sold and fuel sales.
- Record payment totals, including M-Pesa, cash drop, card/PDQ, Shell Card, and invoices.
- Calculate total sales, total money collected, and reconciliation variance.
- Save, view, edit, and delete demo reconciliation records.
- Use the Lubes & LPG workflow.
- Retain a guest's records for approximately 30 days, subject to the demo session expiry policy.

### Guest privacy and isolation

Each browser receives a separate random guest session. The demo API resolves that session on the server and scopes record operations to it. One guest cannot access another guest's demo records through the API. The browser does not connect directly to PostgreSQL.

The demo uses a **separate PostgreSQL database and API**. It is not intended to use the official application's Supabase authentication or production records.

### Demo pages and technical files

- [Reconciliation demo page](shift-app/demo/reconciliation.html)
- [Lubes & LPG demo page](shift-app/demo/lubes-lpg.html)
- [Demo API implementation](shift-app/demo-api/server.js)
- [Demo database schema](shift-app/demo-api/schema.sql)
- [Demo deployment guide](shift-app/demo-api/DEPLOYMENT.md)
- [Demo architecture and operating notes](shift-app/DEMO-MODE.md)

### Live-demo status

The demo code is committed on the `demo-mode` branch, but the public interactive demo is **not live until its dedicated API and database have been deployed and the same-origin HTTPS reverse proxy has been configured**. The HTML files in the repository are source files, not a claim that the complete guest demo is currently operational on GitHub Pages.

The intended deployment serves the demo pages and API from the same HTTPS origin. See the [deployment guide](shift-app/demo-api/DEPLOYMENT.md) before publishing the interactive demo.

---

## 2. Official application — login and management

The official application is the authenticated multi-user version intended for real operational use.

### Attendant experience

Authenticated attendants can:

- Sign in to their accounts.
- Record and reconcile their shifts.
- Save, edit, and delete their own shift records, subject to permissions.
- Review personal shift history and performance.
- Use the reconciliation calculations and supported station workflows.

### Management and administrator experience

Authorized managers and administrators can use management features such as:

- Station-wide statistics and sales summaries.
- Fuel sales and litres reporting.
- Date-range filtering and historical review.
- Attendant account administration.
- Activating and deactivating user access.
- Reviewing combined station information according to role permissions.

The official application uses Supabase Authentication and PostgreSQL Row-Level Security (RLS) for authentication and data access control. Attendant access is restricted to their own records, while authorized administrators can access management information.

**Official application entry point:** [Open the existing hosted application](https://wilsongitonga600-dev.github.io/Petrol-station-Economics/shift-app/)

The official application requires a valid user account. Public registration is disabled.

---

## Core reconciliation workflow

1. The user enters pump meter readings for the shift.
2. The application calculates litres sold for each fuel grade.
3. The application calculates fuel sales from the readings and prices.
4. The user enters the amounts collected through the supported payment methods.
5. The application calculates total money collected and the difference against sales.
6. The reconciliation result is saved to the relevant application database.
7. Authorized users can review saved records and reporting views.

## Technology

### Frontend
- HTML5
- CSS3
- Vanilla JavaScript

### Official application
- Supabase Authentication
- PostgreSQL
- PostgreSQL Row-Level Security (RLS)
- Supabase Edge Functions

### Public demo
- Express.js API
- PostgreSQL in a dedicated demo database
- HttpOnly guest-session cookie
- Server-side session-scoped data access

### Hosting
- Official application: GitHub Pages frontend with Supabase services.
- Intended demo deployment: static pages and API served through the portfolio's HTTPS origin, with Nginx reverse proxying API requests to the demo service.

---

## Repository structure

```text
shift-app/
├── demo/
│   ├── index.html
│   ├── reconciliation.html
│   ├── lubes-lpg.html
│   ├── demo-api-client.js
│   ├── demo-shift-data.js
│   └── demo-lubes-lpg-data.js
├── demo-api/
│   ├── server.js
│   ├── schema.sql
│   ├── package.json
│   ├── .env.example
│   └── DEPLOYMENT.md
├── reconciliation.html
├── schema.sql
├── auth-guard.js
├── shift-data.js
└── supabase-client.js
```

The tree above highlights the principal official and demo files; it is not an exhaustive listing of every file in the repository.

---

## Security and deployment boundary

The demo and official application are separate by design:

- Demo guest sessions and demo records belong in the dedicated demo database.
- Official accounts and production records remain in the official Supabase environment.
- The demo API must not be configured with production database credentials or Supabase service-role secrets.
- The demo API must be deployed behind HTTPS and a same-origin reverse proxy as described in its deployment guide.
- Do not treat the demo as a production records system.

---

## Project goals

- Reduce manual reconciliation errors.
- Make shift calculations consistent and repeatable.
- Improve visibility of shortages, excesses, and sales.
- Give attendants a practical digital recording workflow.
- Give managers reporting and staff-management capabilities.
- Provide a safe public demonstration of the workflow without exposing official user accounts or production records.

---

## Author

**Wilson Gitonga**

Designed and developed as a real-world petrol station operations solution and a full-stack software engineering portfolio project.
