# devin-cli adapter blocked note

Status: blocked, not merged. PR #127 was closed unmerged.

Measured constraint: the strict T3 scope allowed one adapter-only PR and forbade changes to shared interfaces, other adapters, the runner, machine driver, migrations, and CAPY ledger files. Within that scope the adapter could not safely enforce owner identity, persist credential/snapshot state correctly, or satisfy catalog contracts without changing shared contracts. Merging it would have created an adapter that appeared available while violating identity/credential safety expectations.

Credential/terms result: no Devin credential was stored, read, copied, logged, proxied, or used. No `--cloud`, `/handoff`, `devin cloud`, `devin ssh`, or `devin acp` path was enabled. The terms-of-service decision remains mehdi's.

What mehdi does: decide whether to authorize a follow-up architecture unit that changes shared adapter/runner/catalog contracts, or leave the Devin CLI adapter out of Flotilla.
