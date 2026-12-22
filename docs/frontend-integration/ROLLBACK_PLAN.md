# Rollback Plan — `TASK-005`

All `TASK-005` changes are isolated to the `feat/task-005-frontend-production-integration` branch (`frontend/`, `package.json` `lucide-react`, `src/test/exchange_reorganization_suite.ts`, and `docs/frontend-integration/`). No Prisma schema changes, database migrations, or backend service logic changes were introduced.

## Option 1 — Stay on `main` (Pre-Integration)
`main` remains untouched at `dc492a4efac63a9d7f8e817b8d5a0c99076ce8db`:
```bash
git checkout main
npm ci
npm run build:frontend
```

## Option 2 — Revert Integration Commits After Merge
```bash
git revert --no-commit <commit-5> <commit-4> <commit-3> <commit-2>
git commit -m "revert: rollback TASK-005 frontend integration"
npm ci
npm run build:frontend
```

Zero database rollback is required.
