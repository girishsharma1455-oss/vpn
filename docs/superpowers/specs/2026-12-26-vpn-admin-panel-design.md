# Tunnelgate VPN Admin Panel — Short Design Doc

**Date:** 2026-12-26
**Workspace:** `D:\vp`

## Intent
Build a full-stack VPN admin panel with a Rust backend (`backend/`) and Next.js frontend (`frontend/`), persisted with SQLite, runnable via Docker Compose because Rust is not installed locally. First run the base stack to verify connectivity, then deliver the admin portal login page and protected dashboard shell.

## Goals
- Separate `backend/` (Rust + Axum + SQLx/SQLite) and `frontend/` (Next.js App Router + TypeScript + Tailwind CSS) folders.
- Reproducible one-command startup with `docker-compose.yml` and persistent SQLite volume.
- Real admin authentication using Argon2 password hashing, SQLite-backed `admins` table, and HttpOnly JWT session cookies (`POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`).
- Intentional, dark network-ops login page (`/login`) and a minimal protected `/dashboard` landing shell.

## Non-Goals (this phase)
- Live WireGuard/OpenVPN daemon control, peer CRUD, billing, RBAC multi-role management, or email password reset.

## Approaches Considered
1. **Docker Compose for both services + SQLite volume (Chosen):** one command starts Rust backend (`:8080`) and Next.js frontend (`:3000`), avoids local Rust installation and blocked `npm.ps1` script.
2. **Backend in Docker + frontend via local `npm.cmd`:** faster hot reload, still possible anytime without changing project structure.
3. **Full Postgres + migrations stack:** unnecessary operational overhead for an initial VPN admin panel; SQLite via SQLx keeps setup lean and portable.

## Architecture & Calls
- **Backend (`backend/`):** Axum 0.8, Tokio, SQLx 0.8 (bundled SQLite), Argon2, `jsonwebtoken`, `axum-extra` cookies, `tower-http` CORS, `thiserror` typed errors.
- **Database:** SQLite stored at `/app/data/vpn_admin.db` (Docker volume `vpn_admin_data`). Auto-creates `admins` table on startup and seeds the initial admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD` if no row exists for that email.
- **Frontend (`frontend/`):** Next.js 15 App Router, React 19, TypeScript, Tailwind CSS v4, `lucide-react`. Uses `NEXT_PUBLIC_API_URL` (browser calls `http://localhost:8080`) and `INTERNAL_API_URL` (SSR calls `http://backend:8080`).
- **Session security:** `tg_session` cookie (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` controlled by `COOKIE_SECURE` env for local HTTP vs HTTPS prod).
