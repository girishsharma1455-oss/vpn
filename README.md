# Tunnelgate VPN Admin Panel

Full-stack VPN admin portal with a Rust backend (`backend/`) and Next.js frontend (`frontend/`), backed by SQLite and orchestrated with Docker Compose.

## Structure
- `backend/` — Rust (Axum 0.8, Tokio, SQLx/SQLite, Argon2, JWT cookies)
- `frontend/` — Next.js 15 (App Router, TypeScript, Tailwind CSS v4)
- `docker-compose.yml` — Runs both services with a persistent SQLite volume (`vpn_admin_data`)

## Quick Start
```bash
cp .env.example .env
docker compose up -d --build
```

- **Admin Portal:** http://localhost:9000
- **Backend API:** http://localhost:8080/health

### Default local dev credentials
- **Email:** `admin@tunnelgate.local`
- **Password:** `ChangeMe123!`

Change `JWT_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in `.env` before deploying outside local development.

## Auth Endpoints
- `GET /health` — API & SQLite connectivity check
- `POST /api/auth/login` — Verifies Argon2 hash against SQLite `admins`, sets HttpOnly `tg_session` cookie
- `POST /api/auth/logout` — Clears `tg_session` cookie
- `GET /api/auth/me` — Returns the currently authenticated admin
