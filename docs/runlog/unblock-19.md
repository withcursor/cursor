# unblock-19 shared projects

Rows: CAPY-182.

## Measured

- `pnpm --filter @flotilla/server exec vitest run src/projects/shared-projects.test.ts`: 1/1 passed before the full gate.
- The test uses a real ephemeral Postgres database and migrations. It proves an organization member who is not the project owner can create a draft thread and a Captain in an organization-`shared` project, while the same member receives project-not-found for a `private` project and an outsider receives project-not-found for the shared project.
- Implementation is local/fixture-proven only; no live GitHub or vendor behavior is claimed.

## Notes

- Project collaboration uses `org_resources` plus `org_members`; organization sharing does not make the underlying project globally shared.
- CAPY-181 remains `needs-human-login`; no row is claimed for the optional per-member GitHub identity part of this handoff.
