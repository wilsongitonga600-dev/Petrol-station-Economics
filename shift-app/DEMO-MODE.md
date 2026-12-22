# Public Demo Mode

The public demo is a separate copy of the reconciliation and Lubes & LPG pages. The original production pages and their Supabase authentication flow remain unchanged.

## Pages

- `demo/index.html` — entry point
- `demo/reconciliation.html` — interactive shift reconciliation, history and reports
- `demo/lubes-lpg.html` — interactive Lubes & LPG sales and reports

The demo pages reuse the original UI, styling, product catalogue and calculations. Their data adapters call the isolated Express API rather than Supabase. Local draft and price keys are also namespaced to avoid colliding with production browser data.

## Guest identity and ownership

The API creates a random guest identity represented by an HttpOnly cookie. The corresponding token hash is stored in the dedicated demo database. The browser cannot choose or submit a session ID.

All data queries are scoped to the session resolved from that cookie. The database foreign keys cascade-delete a guest's records when the guest session expires and is cleaned up. Session expiry is refreshed on activity and is capped at 30 days from the latest activity.

## Production safety

- No production page is edited by the demo implementation.
- No production Supabase table, policy, function or record is used by the demo.
- No Supabase service-role key is present in the demo frontend or API.
- Demo tables exist only in the separate `petrol_economics_demo` database.
- The API binds to localhost and should be exposed only through the HTTPS Nginx proxy.

Deployment instructions are in [demo-api/DEPLOYMENT.md](demo-api/DEPLOYMENT.md).
