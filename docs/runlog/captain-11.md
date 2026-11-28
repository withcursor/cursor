# captain-11 skill capture

## Claims

measured:
- `skill.save` requires a per-run token, validates the skill shape, writes a draft `SKILL.md` into the user's Drive `/skills/<name>/` path, and creates an approval card `Save skill X?`.
- Drafts are not mounted or callable before approval.
- `syncApprovals` mounts approved drafts through the existing Drive skill store and leaves denied drafts unmounted but auditable in approvals/Drive.
- Approval boundaries are preserved verbatim in the stored skill markdown.

## Test output

```text
$ pnpm --filter @flotilla/server exec vitest run src/skill-capture/skill-capture.test.ts
Tests  4 passed (4)

$ pnpm -r typecheck
exit 0

$ make check
exit 0
```

## Unverified

- Live end-to-end approval in a real Captain run was not exercised.
- Captain runs discover `flotilla-skills`; production synchronization is wired before Captain prompts and through the owning-user route. No live vendor run was used.
