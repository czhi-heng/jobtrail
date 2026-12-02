## What & why
<!-- What does this change and why? Link the TASKS.md item, e.g. "Phase 1.2" -->

## How to test
<!-- Steps a reviewer can follow -->

## Screenshots
<!-- For UI changes, before/after (desktop + mobile) -->

## Review checklist
- [ ] Tests added/updated and `npm test` passes (backend + frontend)
- [ ] Lint + typecheck pass
- [ ] SQL uses placeholders only; new queries have suitable indexes
- [ ] Endpoints scope data to the current user (`user_id = :userId`)
- [ ] API changes reflected in `backend/src/docs/openapi.yaml`
- [ ] UI works on mobile width (≤ 400px) and has accessible labels
- [ ] No secrets or `.env` files committed
