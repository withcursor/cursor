# unblock-25 vendor connectors

Rows: CAPY-422, CAPY-424, CAPY-425, CAPY-426.

## Measured

- `pnpm --filter @flotilla/server exec vitest run src/connectors/connectors.test.ts`: 1/1 passed.
- CAPY-422: fixture Vercel comments/deployments produce best-first URLs: branch aliases before deployment URL.
- CAPY-424: the thread `handleAgentTool` path reads and edits a Paper design through a JSON-RPC MCP `tools/call` mock authenticated with a connector token and caller user id; append increments the mock revision; missing content, invalid mode and a denied foreign caller fail before overwrite.
- CAPY-425: the local catalog contains ClickStack, Supermemory and Keiki; installing ClickStack initializes a mock MCP server, persists installation state in Postgres, returns the existing row id on reinstall, and exposes the installed server through `McpStore.prepare` under the collision-proof `marketplace_<plugin>` key namespace.
- CAPY-426: Firecrawl search and Exa retrieval call local provider mocks with bearer credentials and return normalized results; a missing Firecrawl key returns `firecrawl API key is not configured`.

## Unverified

- Real Vercel, Paper, marketplace vendor, Firecrawl and Exa accounts/API behavior. URL ordering heuristics and connector wire formats are fixture-proven only.

Live check for mehdi: configure real connector endpoints/keys, open a PR preview, read/edit a Paper design from a thread, install one marketplace plugin, and run one web search/retrieval.
