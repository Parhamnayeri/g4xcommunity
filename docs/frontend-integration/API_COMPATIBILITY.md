# API Compatibility Verification — `TASK-005`

All frontend API clients under `frontend/src/services/` continue to route exclusively through production `frontend/src/services/api.ts` using:
- Real `fetch()` with `credentials: 'include'` (HttpOnly session cookies)
- Real CSRF token fetch (`GET /api/csrf-token`) and `x-csrf-token` header injection on mutating methods (`POST`, `PUT`, `PATCH`, `DELETE`)
- Real backend endpoints under `/api/*` (zero mock transport, zero hardcoded fake balances/orders/transactions)

## Verified Backend Compatibility
- `GET /api/me` -> returns `401` `application/json` when unauthenticated; returns live user/roles/permissions when authenticated.
- `GET /api/nonexistent-*` -> returns `404` `application/json` (never SPA HTML).
- `GET /api/public/games`, `GET /api/public/rules` -> verified in headless Chrome (`0` failed requests).
- `GET /api/dashboard/*`, `/api/wallet/*`, `/api/withdrawals/overview`, `/api/exchange/*`, `/api/management/kyc/*`, `/api/owner/finance-center/*` -> verified across automated integration suites (`test:treasury-access`, `test:exchange:reorg`, `test:finance:*`) and live staging server browser QA.
- No backend routes, Prisma models, or Discord bot commands were modified for frontend compatibility.
