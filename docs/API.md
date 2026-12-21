# REST API

Same origin, prefix /api. JSON; errors are {"error":"CODE"}. Authenticated routes accept Authorization: Bearer TOKEN obtained from login. Required Idempotency-Key (8–100 URL-safe chars) on reserve/confirm/cancel. HTTP 400 validation, 401 missing/invalid auth, 403 role, 404 missing resource/other user's booking, 409 conflicts/duplicate/reused key, 503 retryable database timeout, 500 unexpected errors. X-Request-ID included.

| Method | Path | Body / behavior |
|---|---|---|
| GET | /health | DB connectivity |
| POST | /register | email, password (12–128); customer only |
| POST | /login | email, password → token, role |
| POST | /logout | revoke current session |
| GET | /events | upcoming events and venue/pricing |
| GET | /events/:id/seats | seat_id, label, effective state |
| POST | /reservations | eventId, seats (unique 1–8 IDs), strategy optional pessimistic/optimistic |
| GET | /bookings | own latest 100 bookings, historical seats, total |
| POST | /bookings/:id/confirm | no payment; confirms unexpired owned hold |
| POST | /bookings/:id/cancel | releases owned held/confirmed inventory |
| GET | /admin/venues | admin list |
| POST | /admin/venues | name, rows (1–20), columns (1–30) |
| POST | /admin/events | venueId, name, startsAt ISO datetime with zone, priceCents |
Idempotent response is the original successful response, not current state; refresh bookings after replay. Different payload under the same scoped key returns 409. Failed transactions release the key. See tests for actual HTTP examples and status assertions.
