# unblock-18: org admin

Rows: CAPY-361, CAPY-362, CAPY-363, CAPY-365, CAPY-366, CAPY-367.

## Implementation (measured)

- Added migration `0057_org_admin.sql` for sharing settings, org resource visibility/departure state, service users/tokens/grants, departed members, audit log, org soft deletion, and account deletion.
- Added `OrgAdminStore` plus `/api/v1` routes for service users, token-scoped project authorization, visibility actions, sharing defaults, departed work, transfers, org delete/restore, account deletion, and audit log.
- Integrated organization role/invite/removal audit entries, departed-member preservation, deleted-org hiding, and deleted-account login denial.
- Added `#/org-admin` management UI.

## Row proof (measured)

```text
pnpm --filter @flotilla/server exec vitest run src/org-admin/org-admin.test.ts
✓ src/org-admin/org-admin.test.ts (6 tests)
Test Files  1 passed (1)
Tests  6 passed (6)
```

The tests prove: service-user role/project/grant/token scope; shared/private state and actions across project/thread/captain/folder; sharing defaults and private-work refusal; org soft delete/restore and sign-in denial after account deletion; departed work plus thread/captain/project transfer; audit entries for role change, invite, removal, transfer and delete with non-admin access refused.

```text
pnpm --filter @flotilla/web exec vitest run src/features/org-admin/org-admin.test.tsx
✓ src/features/org-admin/org-admin.test.tsx (2 tests)
Test Files  1 passed (1)
Tests  2 passed (2)

pnpm -r typecheck
exit 0

make check
exit 0
```

UI screenshot: `/tmp/u18-org-admin.png` (static fixture rendering; browser capture remains unreliable in this VM).

## Limits / unverified

- Organization resources are registered automatically by database triggers when a user with an active organization creates a project, thread/Captain, or folder. Registry `/private` and `/shared` actions also update the underlying project/thread/folder visibility used by existing read endpoints.
- Transfers update both the registry and existing `projects`, `threads` or `folders` rows when those rows exist.
- Service-token authorization is proven at the organization service boundary; no external vendor/service API is claimed. Deleting an account revokes sessions and API keys, and sole organization owners must transfer ownership before deletion.
- Org restore window is 30 days. No live email, SSO, vendor, or paid API behavior is claimed.
