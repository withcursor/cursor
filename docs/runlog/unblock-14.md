# unblock-14 review machine

ROWS: CAPY-130, CAPY-137, CAPY-151.

- CAPY-130: review runs now have a `ReviewMachineRunner` execution path. The runner creates a dedicated review thread, boots its pool machine, clones the repository into a fresh review checkout, checks out the requested PR head detached, verifies `git rev-parse HEAD` equals that exact SHA, and runs the selected review agent in that checkout.
- CAPY-137: review connection selection is org-only. An explicit connection id is resolved with `scope='org'`; user-scoped keys/subscriptions are refused before a review row is inserted, and non-fake adapters without an explicit pin resolve only enabled connected org connections. The runner reads only the selected org connection's sealed key when the adapter needs API-key auth.
- CAPY-151: review threads default to `machine_size='medium'`, so pool boot requests 4096 MB / 2 CPUs. The machine environment contains no push credential, `remote.origin.pushurl` is set to `readonly:`, and a fixture push fails.

Verification (measured): `src/review-machine/review-machine.test.ts` uses ephemeral Postgres with real migrations, a real temporary git fixture repository, a mock machine driver, `LocalTransport`, and the scripted `fake` adapter. It proves the exact-head checkout, 4096 MB boot request, org-only acceptance/refusal, org key injection, agent cwd/prompt, disabled push URL, and failed push. `src/review-core/review-core.test.ts` still passes as the no-executor metadata regression.

Limitations: production cloning uses an unauthenticated `https://github.com/<owner>/<repo>.git` URL in this fixture implementation, so private-repository live cloning is unverified and likely needs a read-only installation-token mechanism. Org subscription/vendor-login connections are selectable but no vendor-login volume is injected; API-key org connections are the proven auth path. Review execution is asynchronous in production and the fixture does not parse agent output into findings.

Unverified: live GitHub cloning, live vendor review models, real Docker machine behavior, browser behavior, webhook-triggered end-to-end execution, and deployment behavior. No paid APIs, vendor logins, or external services were used.
