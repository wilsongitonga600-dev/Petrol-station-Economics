# Petrol Station Economics — Demo API Deployment

This service is separate from the production Supabase project. It uses a dedicated PostgreSQL database and a random, HttpOnly browser session cookie. The browser never supplies a guest ID and never connects directly to PostgreSQL.

## Architecture

```text
Portfolio-hosted demo pages
          |
          | same-origin HTTPS: /api/petrol-demo/*
          v
        Nginx
          |
          | localhost:4200
          v
    Express demo API
          |
          | dedicated DB role
          v
 petrol_economics_demo
   | demo_sessions
   | demo_shift_reconciliations
   | demo_lubes_lpg_sales
```

Do not point this service at the production database. Do not use the Supabase service-role key. Do not expose PostgreSQL to the public internet.

## 1. Create the dedicated PostgreSQL role and database

On the VPS:

```sh
sudo -u postgres psql
```

At the PostgreSQL prompt:

```sql
CREATE ROLE petrol_demo_app LOGIN;
\password petrol_demo_app
CREATE DATABASE petrol_economics_demo OWNER petrol_demo_app;
\q
```

Use a unique strong password. Do not reuse the production database password.

## 2. Install the demo schema

Copy this directory to a dedicated VPS location, for example `/opt/petrol-economics-demo-api`. Then run:

```sh
cd /opt/petrol-economics-demo-api
psql -h 127.0.0.1 -U petrol_demo_app -d petrol_economics_demo -f schema.sql
```

Enter the demo role password when prompted. This creates only the demo tables in the dedicated database.

## 3. Install and configure the API

```sh
cd /opt/petrol-economics-demo-api
npm install --omit=dev
cp .env.example .env
chmod 600 .env
```

Edit `.env` and set the dedicated database URL and a strong password:

```ini
NODE_ENV=production
HOST=127.0.0.1
PORT=4200
DATABASE_URL=postgresql://petrol_demo_app:YOUR_URL_ENCODED_PASSWORD@127.0.0.1:5432/petrol_economics_demo
DEMO_COOKIE_NAME=petrol_demo_sid
DEMO_SESSION_DAYS=30
DEMO_TRUST_PROXY=1
```

If the password contains URL-reserved characters, URL-encode it. Keep `.env` private and out of Git.

## 4. Run it with systemd

Create a dedicated Linux service account and make the deployed directory readable by it:

```sh
sudo useradd --system --home /opt/petrol-economics-demo-api --shell /usr/sbin/nologin petrol-demo
sudo chown -R petrol-demo:petrol-demo /opt/petrol-economics-demo-api
sudo chmod 600 /opt/petrol-economics-demo-api/.env
```

Create `/etc/systemd/system/petrol-economics-demo.service`:

```ini
[Unit]
Description=Petrol Station Economics Demo API
After=network.target postgresql.service
Wants=postgresql.service

[Service]
Type=simple
User=petrol-demo
Group=petrol-demo
WorkingDirectory=/opt/petrol-economics-demo-api
EnvironmentFile=/opt/petrol-economics-demo-api/.env
ExecStart=/usr/bin/node /opt/petrol-economics-demo-api/server.js
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/opt/petrol-economics-demo-api

[Install]
WantedBy=multi-user.target
```

Then enable the service:

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now petrol-economics-demo
sudo systemctl status petrol-economics-demo
```

The service listens only on 127.0.0.1.

## 5. Add the Nginx same-origin proxy

Inside the HTTPS server block for the domain that serves the demo pages:

```nginx
location /api/petrol-demo/ {
    proxy_pass http://127.0.0.1:4200/api/petrol-demo/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Validate and reload:

```sh
sudo nginx -t
sudo systemctl reload nginx
```

The demo pages should be served from the same HTTPS origin as this API path. This keeps the HttpOnly cookie same-origin and avoids cross-site cookie requirements. If the demo pages are served from GitHub Pages instead, first arrange a same-origin reverse proxy or a carefully configured cross-origin deployment; do not simply change the browser fetch to a different host.

## 6. Deploy the static demo pages

Serve the contents of `shift-app/demo/` at a portfolio path such as `/demos/petrol-station-economics/`. Keep these files together:

- `index.html`
- `reconciliation.html`
- `lubes-lpg.html`
- `demo-api-client.js`
- `demo-shift-data.js`
- `demo-lubes-lpg-data.js`

The API client defaults to the same-origin path `/api/petrol-demo`.

## 7. Verify isolation and expiry

1. Open the demo in browser A and save a shift.
2. Open the demo in a separate private window/browser B. It should show no records from browser A.
3. Save a Lubes & LPG entry in each browser and verify each sees only its own entry.
4. Edit and delete records in each browser; only that browser's own rows should change.
5. Confirm the production Supabase project and production pages are unchanged.
6. After the session has been inactive for 30 days, the API rejects its cookie. Expired session rows and their demo records are deleted on the next new-session creation.

The 30-day expiry is sliding: normal API activity refreshes the expiry, so a returning guest can continue using their own demo data. Clearing browser cookies or using another browser creates a new isolated demo identity.

## Operational notes

- The API limits request volume and JSON body size.
- Every read, update and delete is scoped by the server-resolved session ID.
- Session tokens are random, stored only as SHA-256 hashes in PostgreSQL, and sent in an HttpOnly cookie.
- PostgreSQL is not exposed publicly.
- Do not add demo endpoints to the production Supabase project.
- Back up or purge this demo database independently from production.
