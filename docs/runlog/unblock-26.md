# unblock-26 sso oidc saml

Rows: CAPY-368, CAPY-369, CAPY-370.

## Measured

- `pnpm --filter @flotilla/server exec vitest run src/sso/sso.test.ts`: 1/1 passed.
- CAPY-368: OIDC authorization-code PKCE sign-in completes against a local test IdP; RS256 `id_token` signature, issuer, audience, nonce and expiry are verified through JWKS. A signed local SAML 2.0 response signs in; a tampered response is refused.
- CAPY-369: domain verification issues a `_flotilla-challenge` TXT value, a fake resolver with the right value verifies it, and a wrong value fails.
- CAPY-370: Require SSO blocks password login for the verified domain; passkey registration requires an SSO-backed session and verifies a one-time challenge signature; an admin/provider-management path can switch the provider configuration.

## Unverified

- Live Google Workspace, Okta, Entra ID, JumpCloud, OneLogin, Keycloak, Auth0 and arbitrary SAML/OIDC provider behavior.
- Browser WebAuthn ceremonies; the fixture proves the post-SSO challenge/signature and durable credential state, not a platform authenticator.
- SAML XML canonicalization interoperability with real IdPs is fixture-limited.

Live check for mehdi: configure one real OIDC provider and one real SAML provider, verify a real DNS TXT record, require SSO for that domain, sign in, and register a browser passkey.
