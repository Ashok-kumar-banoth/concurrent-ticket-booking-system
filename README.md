# Seatline — Concurrent Ticket Booking System

An interview-focused full-stack reservation system. React + TypeScript, Express, node-postgres, PostgreSQL. No real payment, queue, cache or microservices.

## Run (Windows PowerShell / Linux)
Requires Node 24 and Docker Desktop/Compose for the local database.
```powershell
git clone https://github.com/Ashok-kumar-banoth/concurrent-ticket-booking-system.git
cd concurrent-ticket-booking-system
npm ci
docker compose up -d --wait
npm run seed
npm run build
npm start
```
Open http://127.0.0.1:3000. Register with your own 12+ character password, select an event and up to eight seats, reserve for 120 seconds, confirm or cancel. To provision the optional admin before the first seed, set `$env:ADMIN_PASSWORD = Read-Host "Choose a local demo admin password"` (PowerShell) or supply ADMIN_PASSWORD in your shell; login as admin@example.test. Seed is idempotent for the demo venue. Use an isolated local database; default Docker credentials are intentionally local only.

```powershell
npm test
npm run benchmark
```
Tests/benchmark create and destroy their own temporary PostgreSQL process using a pinned embedded PostgreSQL package (19.0 beta distribution), no Docker required. Docker uses stable PostgreSQL 16; its startup was not verified locally. Node 24 x64 supported. Benchmark overwrites results/benchmark.json; save separately if comparing historical runs.

## Architecture
Browser (React) → HTTP JSON Express → bounded pg pool (20 connections) → PostgreSQL. Single process, same origin. No process-local seat ownership. API uses request IDs, role/ownership checks and schema validation. See [design](docs/DESIGN.md) and [API reference](docs/API.md).

## Verified local evidence
16 tests including real PostgreSQL isolation, deadlock detection, 32-client competing requests in both modes, atomic multi-seat rollback, expiration/reclaim, repeated keys, ownership, RBAC, cancellation and database constraints. Type-check and production frontend build passed. [Raw benchmark](results/benchmark.json) includes 12 bursts (384 reserve attempts): both strategies confirmed exactly one booking per hot-seat burst and 32 per disjoint-seat burst; no duplicate confirmed history or inconsistent confirmed inventory. Latency includes reserve and confirmation for winners; conflicts only reserve. The first run is cold; timings vary. No production SLA or speedup claim.

EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) compares primary-key point lookup with planner index paths disabled, using a 6,000-seat fixture plus prior benchmark rows. See raw output. This is an illustrative forced sequential baseline, not a real workload speedup.

## Scope
Local prototype. No real payment, email OTP, TLS termination, distributed rate limiting, event editing/deletion, refunds, session/key retention jobs or production load capacity. Expired holds are reclaimed lazily using the database clock. Do not expose the demo on an untrusted network. No existing portfolio repository modified.
