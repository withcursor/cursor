# unblock-16: forks and side chat

ROWS: CAPY-063, CAPY-064, CAPY-065.

## What changed

- Added `thread_forks` plus `apps/server/src/forks`: owner-checked fork creation, conversation/run/event copy with namespaced ids, deterministic local summary prompts, fresh-workspace volume copies, same-machine side-chat placement, copied-workspace execution cwd, and one-time copied adapter-session resume.
- Added `/threads/:id/forks` API and registered the lifecycle module. Slash commands `/side`, `/fork` and `/fork-summary` dispatch through the runner command hook.
- Runner now persists adapter session ids on runs, supports feature-module fork commands, copied-session resume, copied cwd validation and shared-machine holds/releases.
- Web composer intercepts the fork slash commands, selection of transcript text offers `Fork` and `Side chat`, Cmd/Ctrl+Shift+S starts a side chat, and created threads open as browser tabs.

## Proof (measured)

`pnpm --filter @flotilla/server exec vitest run src/forks/forks.test.ts`: 3/3 passed.

- CAPY-063: `/side` copied the parent user/agent events, used the parent fake session through `adapter.resume`, copied `wip.txt` (an uncommitted workspace file) into `/workspace/.flotilla-forks/<child>/repo`, started no second container, and returned `openAs: "tab"`.
- CAPY-064: `/fork` copied conversation/workspace to an idle fresh-machine child titled `Fork of Investigate checkout`; `/fork-summary` copied the workspace but its only user prompt was the deterministic local summary, with no copied session id.
- CAPY-065: fork and side-chat children created from `select this exact passage` both sent a first agent prompt containing `> select this exact passage`; non-owners received 404.

Related regression proof: `src/runner/runner-queue.test.ts` and `src/subagent-core/subagent-core.test.ts` passed with the fork runner changes (27/27 across the three files). Review-hardening regression proof: `src/forks/forks.test.ts`, `src/git/mirror.test.ts` and `src/thread-lifecycle/thread-lifecycle.test.ts` passed (21/21), covering copied-checkout branch creation, redacted stored passage transcripts, empty-project cwd selection and ownership transfer of same-machine side chats.

`pnpm --filter @flotilla/web exec vitest run src/features/forks/forks.test.tsx src/features/thread-composer/thread-composer.test.ts`: 11/11 passed. This proves the selection actions, slash-command parser and tab opener model; it is not a browser screenshot proof.

## Unverified / limits

- Real vendor session state is unverified: the fixture proves the copied fake session id is passed to `adapter.resume`, but vendor CLI session files are outside the workspace copy in some adapters.
- Real Docker production volume copy is implemented with a bounded networkless helper container, but the focused test uses a local copier mock rather than a live Docker volume copy. The helper mounts the destination at the image-owned `/workspace` path so the `node` copy user can write it.
- Browser interaction is static/model-tested only in this unit; no paid APIs, vendor logins, deployment or live external service was used.
- Side chats intentionally share the source container. `/run/flotilla` run configuration is still machine-global, so simultaneous parent/side runs have the same machine-level config path limitation as the existing runner architecture. Ownership transfer recursively transfers same-machine side chats with their host. Before a host is deleted, same-machine side-chat copies are moved into child-owned volumes and converted to fresh machines rather than being silently orphaned.
