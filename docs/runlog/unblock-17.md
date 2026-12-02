# unblock-17: org core

Rows: CAPY-357, CAPY-358, CAPY-359, CAPY-360, CAPY-364.

## Implementation (measured)

- Added migration `0056_org_core.sql` with organizations, owner/admin/member memberships, hashed single-use expiring invitations, DNS-verified organization domains, per-user active organization state, and user email-verification state.
- Added `OrgStore` and `/api/v1` organization routes for create/list/switch/active organization, invites, invite acceptance/revocation, domain proof/verification/join, role changes, and member removal.
- Added `#/orgs` web UI for creating and switching organizations, joinable verified-domain organizations, active-org members, invites, domain proof, roles, and removal controls.

## Row proof (measured)

Command:

```text
pnpm --filter @flotilla/server exec vitest run src/orgs/orgs.test.ts
```

Result:

```text
✓ src/orgs/orgs.test.ts (5 tests) 2020ms
Test Files  1 passed (1)
Tests  5 passed (5)
```

The five tests prove the handoff rows directly:

- CAPY-357: owner/admin/member roles exist; a second owner can be promoted; the last owner cannot be demoted or removed.
- CAPY-358: an admin invite stores a SHA-256 token hash rather than the bearer token; acceptance creates a member; reuse is refused; a revoked pending invite is refused.
- CAPY-359: verification fails before the `_flotilla.<domain>` DNS TXT proof exists, succeeds with the fixture resolver proof, permits a verified matching email user to join without an invite, and refuses unverified/nonmatching emails.
- CAPY-360: admins promote, demote, and remove members; a member cannot change roles or remove themselves.
- CAPY-364: the same user creates first/second organizations, switches active organization, and `/orgs/active` returns only the active organization's member data.

Web command:

```text
pnpm --filter @flotilla/web exec vitest run src/features/orgs/orgs.test.tsx
```

Result:

```text
✓ src/features/orgs/orgs.test.tsx (3 tests)
Test Files  1 passed (1)
Tests  3 passed (3)
```

Typecheck:

```text
pnpm -r typecheck
# exit 0
```

Full gate before PR:

```text
make check
# exit 0; apps/server: 86 files passed, 388 passed and 1 skipped
```

UI screenshot: `/tmp/u17-orgs.png` (fixture rendering of the organization management screen). Browser/headless-Chrome capture timed out in this VM, so this is a static fixture screenshot rather than a full authenticated end-to-end browser capture.

## Limits / unverified

- Invitation acceptance, token hashing, revocation, and membership effects are tested. SMTP/email delivery is not implemented or claimed; the inviter receives/copies the token locally.
- Domain verification uses real `node:dns` TXT lookup in production; tests use an injected local resolver fixture, not public DNS.
- The `users.email_verified` state is enforced and test-controlled, but this unit does not add a standalone email-verification workflow.
- Active-org isolation is proven for organization-owned data in this unit. Existing threads/projects/usage rows are not globally rewritten to organization tenancy here.
- No live vendor services or paid APIs were used.
