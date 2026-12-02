# captain-09 citation report

## Claims

measured:
- Report JSON supports `claims[]` with `text`, `label`, `sources[]` (`url`, `quote`, `fetchedHash`) and `unverified[]`.
- Measured claims require at least one source; inferred claims require supporting claim indexes.
- Quotes match exact normalized text first, with token-overlap fallback labelled `fuzzy`.
- Stored fetched text is looked up by content hash; URLs never fetched fail.
- URL re-check uses HEAD then GET fallback and accepts only 2xx/3xx.
- Invented quotes and unreachable URLs fail; failed reports render an `unverified` banner.

## Test output

```text
$ pnpm --filter @flotilla/server exec vitest run src/research-report/research-report.test.ts
Tests  4 passed (4)

$ pnpm -r typecheck
exit 0
```

## Unverified

- The route checker uses the in-memory fetch store seam; production shared-cache wiring with captain-05 is unverified (no live search/fetch keys).
