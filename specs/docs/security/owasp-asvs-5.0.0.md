---
title: OWASP ASVS 5.0.0 complete control ledger
description: ASVS 5.0.0 control ledger assessed in 2026 with a 2026-10-27 authentication event update.
---

# OWASP ASVS 5.0.0 complete control ledger

Original assessment date: 2026-08-18. Authentication and related controls amended: 2026-10-27, after the Account Kit cutover. Password screening, absolute session expiry, edge configuration and the 2026-11-30 package releases amended: 2026-11-30. The 2026-12-02 package releases amended: 2026-12-02. The 2026-12-06 package releases amended: 2026-12-06. The 2026-12-09 package releases amended: 2026-12-09. Every Level 1–3 requirement is assessed. Password-only deployments do not meet the Level 2 multi-factor requirement.
Baseline: OWASP Application Security Verification Standard 5.0.0 (May 2025), 345 requirements.

This ledger is an evidence-based source/configuration review, not an OWASP certification. It uses:

- **Pass** — implemented or deliberately avoided, with repository evidence and tests where practical;
- **Partial** — meaningful controls exist, but a clause, deployment proof or higher-assurance aspect is incomplete;
- **Gap** — applicable requirement is not implemented;
- **N/A** — the governed technology/function does not exist in CapacityLens.

An inherited library/framework control is only marked Pass where the application constrains its use
and the behaviour is covered by configuration/tests or the maintained library contract. External
TLS, disks, collectors, secret stores and external authentication policy cannot become Pass merely because
an environment acknowledgement is set; those stay Partial where deployment evidence is required.
Requirement descriptions are not reproduced here; use the [official ASVS 5.0.0 release](https://github.com/OWASP/ASVS/tree/v5.0.0_release) alongside these IDs.

Original 2026-08-18 totals: **200 Pass, 48 Partial, 7 Gap and 90 N/A = 345**. The current
rows, including the source-backed download assessment in V5.4, total
**161 Pass, 56 Partial, 10 Gap and 118 N/A = 345**. These counts do not represent certification.

## V1 Encoding and sanitization

| Section                    | Evidence summary                                                                                            | Pass                                   | Partial | Gap | N/A                                                              |
| -------------------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------- | ------- | --- | ---------------------------------------------------------------- |
| V1.1 Architecture          | AdonisJS BodyParser owns parsing; shared sanitisation precedes domain use; React/JSON perform contextual output encoding | V1.1.2 | V1.1.1 | — | — |
| V1.2 Injection prevention  | React text nodes, encoded URL components, structured JSON, parameterized SQLite, fixed/bounded regex        | V1.2.1, V1.2.2, V1.2.3, V1.2.4, V1.2.9 | —       | —   | V1.2.5, V1.2.6, V1.2.7, V1.2.8, V1.2.10                          |
| V1.3 Sanitization          | No eval; context-specific codecs/lengths; operator-only HTTPS URL allow-list; bounded fixed regex; account email uses structured SMTP transport fields | V1.3.2, V1.3.3, V1.3.6, V1.3.12 | V1.3.11 | — | V1.3.1, V1.3.4, V1.3.5, V1.3.7, V1.3.8, V1.3.9, V1.3.10 |
| V1.4 Memory/numeric safety | Memory-safe JS/TS runtime, bounded integer parsers and explicit shutdown/resource release                   | V1.4.1, V1.4.2, V1.4.3                 | —       | —   | —                                                                |
| V1.5 Safe parsing          | Typed JSON/object allow-listing; Node URL parser; no XML                                                    | V1.5.2                                 | V1.5.3  | —   | V1.5.1                                                           |

## V2 Validation and business logic

| Section                 | Evidence summary                                                                                        | Pass                   | Partial | Gap | N/A            |
| ----------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------- | ------- | --- | -------------- |
| V2.1 Documentation      | `specs/decisions.md`, domain invariants and control inventory define shape/context/limits | V2.1.1, V2.1.2, V2.1.3 | —       | —   | —              |
| V2.2 Enforcement        | Server/domain validation is authoritative; related entity/company/date/activity rules checked           | V2.2.1, V2.2.2, V2.2.3 | —       | —   | —              |
| V2.3 Flows/transactions | Setup/invite/link/cutover order, SQLite transactions, sync provenance, stale-import checks and atomic replacement | V2.3.1, V2.3.2, V2.3.3 | —       | —   | V2.3.4, V2.3.5 |
| V2.4 Anti-automation    | API/health throttling and request/import/batch bounds                                                   | V2.4.1                 | —       | —   | V2.4.2         |

## V3 Web frontend security

| Section                    | Evidence summary                                                                                                                                                                           | Pass                                                   | Partial        | Gap | N/A            |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ | -------------- | --- | -------------- |
| V3.1 Browser feature model | Evergreen-browser cross-browser suite and security headers; no full incompatible-browser block                                                                                             | —                                                      | V3.1.1         | —   | —              |
| V3.2 Rendering context     | JSON MIME/nosniff/CORP plus React text rendering and TypeScript module scope                                                                                                               | V3.2.1, V3.2.2, V3.2.3                                 | —              | —   | —              |
| V3.3 Cookies               | HTTPS emits Secure, Path=/, domain-free `__Host-` cookies; HTTP loopback uses development names; SameSite=Lax, HttpOnly and bounded cookies                                                | V3.3.1, V3.3.2, V3.3.3, V3.3.4, V3.3.5                 | —              | —   | —              |
| V3.4 Browser headers       | One-year HSTS covering subdomains for an HTTPS public URL, one header per response from the backend or a supplied HTTPS edge, exact CORS, one application CSP, nosniff, no-referrer, frame denial and COEP/COOP/CORP | V3.4.1, V3.4.2, V3.4.4, V3.4.5, V3.4.6, V3.4.7, V3.4.8 | V3.4.3         | —   | —              |
| V3.5 Cross-origin controls | Unsafe Origin/Fetch-Metadata rejection, correct methods, no JSONP/script data, same-origin CORP                                                                                            | V3.5.1, V3.5.2, V3.5.3, V3.5.6, V3.5.7, V3.5.8         | —              | —   | V3.5.4, V3.5.5 |
| V3.6 External assets       | Runtime JS/CSS/fonts are self-hosted; no CDN runtime dependency                                                                                                                            | V3.6.1                                                 | —              | —   | —              |
| V3.7 Client behavior       | Supported web platform; preload and incompatible-browser behaviour remain deployment-dependent | V3.7.1, V3.7.2, V3.7.3 | V3.7.4, V3.7.5 | — | — |

## V4 API and web service

| Section              | Evidence summary                                                                                                    | Pass                   | Partial                        | Gap | N/A                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------- | ---------------------- | ------------------------------ | --- | ------------------------------ |
| V4.1 HTTP use        | Correct content types and explicit methods; deployed TLS behaviour needs operator evidence | V4.1.1, V4.1.4 | V4.1.2, V4.1.3 | — | V4.1.5 |
| V4.2 Message framing | AdonisJS/Node framing; deployed proxy and outbound URI/header compatibility need evidence | — | V4.2.1, V4.2.2, V4.2.3, V4.2.4, V4.2.5 | — | — |
| V4.3 GraphQL         | No GraphQL endpoint                                                                                                 | —                      | —                              | —   | V4.3.1, V4.3.2                 |
| V4.4 WebSocket       | No WebSocket endpoint                                                                                               | —                      | —                              | —   | V4.4.1, V4.4.2, V4.4.3, V4.4.4 |

## V5 File handling

| Section               | Evidence summary                                                                                               | Pass           | Partial | Gap | N/A                            |
| --------------------- | -------------------------------------------------------------------------------------------------------------- | -------------- | ------- | --- | ------------------------------ |
| V5.1 Documentation    | JSON import is the sole file-like input; AdonisJS BodyParser defaults apply                                     | V5.1.1         | —       | —   | —                              |
| V5.2 Uploaded content | JSON content parsed by AdonisJS BodyParser and checked for valid table/row structure; extension/content agreement is not enforced | V5.2.1 | V5.2.2 | — | V5.2.3, V5.2.4, V5.2.5, V5.2.6 |
| V5.3 Storage/path     | Server data/audit/backup paths are operator configuration, not user filenames; no public uploaded code/archive | V5.3.2         | —       | —   | V5.3.1, V5.3.3                 |
| V5.4 Downloads        | The server serves projected JSON as an attachment with a fixed filename. The browser saves the response with the same filename. | V5.4.1, V5.4.2 | — | — | V5.4.3 |

## V6 Authentication

| Section                          | Evidence summary                                                                                                                                                                                                         | Pass                                                                                     | Partial | Gap            | N/A                            |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- | ------- | -------------- | ------------------------------ |
| V6.1 Documentation               | Password pathways, throttling, password length, offline common/context/email screening and the lack of local MFA are documented | V6.1.1, V6.1.2, V6.1.3 | — | — | — |
| V6.2 Passwords                   | 8–128, change/current-password flow, no composition rule, paste/managers, exact bytes and no periodic expiry; offline common-password, account-email and product-name screening; no breached-password lookup | V6.2.1, V6.2.2, V6.2.3, V6.2.4, V6.2.5, V6.2.6, V6.2.7, V6.2.8, V6.2.9, V6.2.10, V6.2.11 | — | V6.2.12 | — |
| V6.3 Authentication controls     | API throttling and no default account; failed-challenge indistinguishability across responses and timing remains unproved | V6.3.1, V6.3.2, V6.3.4, V6.3.6 | V6.3.7, V6.3.8 | V6.3.3, V6.3.5 | — |
| V6.4 Recovery                    | Production setup avoids initial passwords; password reset revokes sessions; stopped-server recovery issues a reset link only for an eligible sole Owner; no product-admin reset flow | V6.4.1, V6.4.2, V6.4.3 | V6.4.6 | — | V6.4.4, V6.4.5 |
| V6.5 Factor properties | No local authenticator, TOTP enrolment or recovery-code flow | — | — | — | V6.5.1, V6.5.2, V6.5.3, V6.5.4, V6.5.5, V6.5.6, V6.5.7, V6.5.8 |
| V6.6 Out-of-band/PSTN            | No SMS, phone, email-code or push factor                                                                                                                                                                                 | —                                                                                        | —       | —              | V6.6.1, V6.6.2, V6.6.3, V6.6.4 |
| V6.7 Cryptographic authenticator | No hardware cryptographic authenticator                                                                                                                                                                                  | —                                                                                        | —       | —              | V6.7.1, V6.7.2                 |
| V6.8 Federated identity          | CapacityLens has no identity-provider sign-in or federation function | — | — | — | V6.8.1, V6.8.2, V6.8.3, V6.8.4 |

## V7 Session management

| Section                          | Evidence summary                                                                                                                    | Pass                                   | Partial | Gap | N/A |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | ------- | --- | --- |
| V7.1 Documentation               | The 14-day inactivity timeout, 90-day absolute lifetime and unlimited concurrent sessions are documented | V7.1.2 | V7.1.1 | — | V7.1.3 |
| V7.2 Token creation/verification | Backend stateful CSPRNG reference sessions; new token on authentication                                                             | V7.2.1, V7.2.2, V7.2.3, V7.2.4         | —       | —   | —   |
| V7.3 Timeouts                    | Server-enforced 14-day sliding inactivity expiry and 90-day absolute lifetime | V7.3.1, V7.3.2 | — | — | — |
| V7.4 Termination                 | Sign-out, expiry, account deletion and password change/reset invalidate sessions; an Owner or Admin signs a member they manage out everywhere from Team & access | V7.4.1, V7.4.2, V7.4.3, V7.4.4, V7.4.5 | — | — | — |
| V7.5 Reauthentication | Password confirmation protects sensitive operations; password confirmations are single-use and bound to the user, session, company, action and intent | V7.5.1, V7.5.3 | — | V7.5.2 | — |
| V7.6 Federation                  | CapacityLens has no identity-provider session federation; session creation follows explicit user sign-in | V7.6.2 | — | — | V7.6.1 |

## V8 Authorization

| Section                      | Evidence summary                                                                                                                                                                           | Pass                           | Partial | Gap    | N/A |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------ | ------- | ------ | --- |
| V8.1 Documentation           | Function/data/field/action rules and per-action password confirmations are documented | V8.1.1, V8.1.2, V8.1.3, V8.1.4 | — | — | — |
| V8.2 Enforcement             | Central role/action, company/object/parent-reference and field rules; project-bound writes fail closed when the parent cannot be resolved in-company; no adaptive environment/device engine | V8.2.1, V8.2.2, V8.2.3         | —       | V8.2.4 | —   |
| V8.3 Trusted layer/immediacy | Server-side DB membership on every operation; changes/revocations immediate; no privilege-bearing intermediary                                                                             | V8.3.1, V8.3.2, V8.3.3         | —       | —      | —   |
| V8.4 Multi-tenancy/admin | Independent cross-company enforcement; specified sensitive actions require an action-bound password confirmation; no local MFA or continuous device/risk assessment | V8.4.1 | V8.4.2 | — | — |

## V9 Self-contained tokens

| Section        | Evidence summary                                                                                                        | Pass                   | Partial | Gap | N/A    |
| -------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------- | ------- | --- | ------ |
| V9.1 Integrity | CapacityLens does not use self-contained application tokens | — | — | — | V9.1.1, V9.1.2, V9.1.3 |
| V9.2 Claims    | CapacityLens does not issue or accept self-contained access tokens | — | — | — | V9.2.1, V9.2.2, V9.2.3, V9.2.4 |

## V10 OAuth and OIDC

| Section                    | Evidence summary                                                                                             | Pass                               | Partial | Gap | N/A                                                                                                                                                   |
| -------------------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------- | ------- | --- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| V10.1 Token/client binding | CapacityLens has no OAuth client flow | — | — | — | V10.1.1, V10.1.2 |
| V10.2 Client flows         | CapacityLens has no OAuth client flow | — | — | — | V10.2.1, V10.2.2, V10.2.3 |
| V10.3 Resource server      | CapacityLens does not accept OAuth access tokens as an API resource server                                   | —                                  | —       | —   | V10.3.1, V10.3.2, V10.3.3, V10.3.4, V10.3.5                                                                                                           |
| V10.4 Authorization server | CapacityLens is not an OAuth authorization server                                                            | —                                  | —       | —   | V10.4.1, V10.4.2, V10.4.3, V10.4.4, V10.4.5, V10.4.6, V10.4.7, V10.4.8, V10.4.9, V10.4.10, V10.4.11, V10.4.12, V10.4.13, V10.4.14, V10.4.15, V10.4.16 |
| V10.5 OIDC relying party   | CapacityLens has no OpenID Connect relying-party flow | — | — | — | V10.5.1, V10.5.2, V10.5.3, V10.5.4, V10.5.5 |
| V10.6 OpenID Provider      | CapacityLens is not an OpenID Provider                                                                       | —                                  | —       | —   | V10.6.1, V10.6.2                                                                                                                                      |
| V10.7 Consent              | CapacityLens is not an authorization server managing third-party grants                                      | —                                  | —       | —   | V10.7.1, V10.7.2, V10.7.3                                                                                                                             |

## V11 Cryptography

| Section                       | Evidence summary                                                                                                                                                    | Pass                               | Partial          | Gap     | N/A     |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ---------------- | ------- | ------- |
| V11.1 Inventory/lifecycle     | Repository crypto inventory reviewed by hand, without automated implementation-path discovery; deployment key rotation/PQC migration remain operator/planning work | V11.1.2                            | V11.1.1, V11.1.3, V11.1.4 | —       | —       |
| V11.2 Design/implementation   | Node/Web Crypto, Account Kit and AdonisJS primitives, ≥128-bit random tokens and fail-closed errors; password scrypt parameters are documented separately | V11.2.1, V11.2.3, V11.2.5 | V11.2.2, V11.2.4 | — | — |
| V11.3 Symmetric encryption    | `config/encryption.ts` declares AES-256-GCM with `APP_KEY`, but current call sites and protected stored data are not established | — | V11.3.1, V11.3.2, V11.3.3, V11.3.4 | — | V11.3.5 |
| V11.4 Hash/KDF                | SHA-256 token and intent digests; password verifier uses OWASP-minimum scrypt `N=2^14`, `r=8`, `p=5`; no password-derived application encryption key | V11.4.1, V11.4.2, V11.4.3 | — | — | V11.4.4 |
| V11.5 Randomness              | Platform CSPRNG with ≥128-bit security for tokens/keys and OS heavy-demand behaviour                                                                                 | V11.5.1, V11.5.2                   | —                | —       | —       |
| V11.6 Key generation/exchange | Platform-approved generation and TLS exchange primitives                                                                                                            | V11.6.1, V11.6.2                   | —                | —       | —       |
| V11.7 In-use data             | Data minimisation/short-lived values exist; no full-memory encryption and necessary plaintext exists while processing                                               | —                                  | V11.7.2          | V11.7.1 | —       |

## V12 Secure communication

| Section                 | Evidence summary                                                                                                                                                                                                   | Pass    | Partial          | Gap              | N/A              |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- | ---------------- | ---------------- | ---------------- |
| V12.1 TLS configuration | Public TLS/version/ciphers are proxy/operator evidence; no mTLS client; OCSP/ECH not supplied by app                                                                                                               | —       | V12.1.1, V12.1.2 | V12.1.4, V12.1.5 | V12.1.3          |
| V12.2 Public services   | Documentation mandates public TLS/trusted certificates, but source review cannot verify a deployed endpoint                                                                                                        | —       | V12.2.1, V12.2.2 | —                | —                |
| V12.3 Other connections | Current native nginx uses HTTP over loopback, a separate native proxy trusted by address uses HTTP over a private network the operator provides, and Compose nginx uses HTTP over the private network. The archive-era per-install TLS identity is historical. Configured SMTP verifies the server certificate. The deployed internal route and external monitoring/operator protocols still need deployment evidence. | V12.3.2 | V12.3.1, V12.3.3 | — | V12.3.4, V12.3.5 |

The V12.3 classifications retain the recorded assessment. The current Compose hop uses neither
internal TLS certificates nor a separately authenticated proxy identity. Its private network
does not establish either guarantee. Reassess V12.3.1 and V12.3.3–V12.3.5 against the chosen
deployment before making a new claim.

## V13 Configuration

| Section                       | Evidence summary                                                                                                                                                              | Pass                                                          | Partial                   | Gap     | N/A     |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------- | ------- | ------- |
| V13.1 Communication/resources | Communication inventory defines socket/service/work maxima, queue/timeout/refusal behaviour and recovery; deployment certificate/credential rotation remains operator-specific | V13.1.1, V13.1.2                                              | V13.1.3, V13.1.4          | —       | —       |
| V13.2 Backend communication   | Unprivileged components, no defaults, fixed/configured outbound endpoints; network egress and connection policy require deployment controls                                   | V13.2.2, V13.2.3                                              | V13.2.4, V13.2.5, V13.2.6 | —       | V13.2.1 |
| V13.3 Secret management       | Docs require secret manager/least privilege/rotation; env delivery is supported, not a vault/HSM or enforced expiry                                                           | —                                                             | V13.3.1, V13.3.2, V13.3.4 | V13.3.3 | —       |
| V13.4 Production exposure     | `.dockerignore`, root-only `.git` in the native install, production-only dependencies, no debug/reset, no listing/TRACE, intentional health, no detailed backend versions, exact static-file handling                 | V13.4.1, V13.4.2, V13.4.3, V13.4.4, V13.4.5, V13.4.6, V13.4.7 | —                         | —       | —       |

## V14 Data protection

| Section                      | Evidence summary                                                                                                                        | Pass                               | Partial                   | Gap | N/A     |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------------- | --- | ------- |
| V14.1 Classification         | Privacy/control inventories identify data classes and application/operator protections                                                  | V14.1.1, V14.1.2                   | —                         | —   | —       |
| V14.2 Server-side protection | API no-store, no trackers, projection/minimisation, fragment-borne link tokens and 404 file behaviour; deployment storage and retention remain partial  | V14.2.1, V14.2.2, V14.2.3, V14.2.5, V14.2.6 | V14.2.4, V14.2.7 | —   | V14.2.8 |
| V14.3 Browser data           | API no-store; scheduling and identity snapshots are not persisted in the browser; no universal Clear-Site-Data | V14.3.2                            | V14.3.1, V14.3.3          | —   | —       |

## V15 Secure coding and architecture

| Section                        | Evidence summary                                                                                                                        | Pass                                                          | Partial | Gap | N/A                       |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------- | --- | ------------------------- |
| V15.1 Documentation/inventory  | Severity-tiered remediation targets in `.github/SECURITY.md`, SBOM/third parties, expensive/risky/dangerous function inventory                                                    | V15.1.1, V15.1.2, V15.1.3, V15.1.4, V15.1.5                   | —       | —   | —                         |
| V15.2 Components/resources     | Audits/scans, bounded heavy paths, minimal production graph with leak assertion, lockfile-recorded patch, non-root read-only containers | V15.2.1, V15.2.2, V15.2.3, V15.2.4, V15.2.5                   | —       | —   | —                         |
| V15.3 Defensive implementation | Output projection, no-redirect outbound call, allowlisted fields, trusted proxy, strict TS/types/prototype/parameter handling           | V15.3.1, V15.3.2, V15.3.3, V15.3.4, V15.3.5, V15.3.6, V15.3.7 | —       | —   | —                         |
| V15.4 Concurrency              | SQLite transaction checks and single-process ownership; no import worker threads or separate worker lock lifecycle; async scrypt uses the shared libuv threadpool and no fairness guard was identified | V15.4.2 | V15.4.4 | — | V15.4.1, V15.4.3 |

## V16 Security logging and error handling

| Section                | Evidence summary                                                                                                                                                                                                                                                                        | Pass                               | Partial          | Gap | N/A |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ---------------- | --- | --- |
| V16.1 Inventory        | Layer/event/format/destination/sensitivity inventory exists; actual access control and retention need operator evidence | — | V16.1.1 | — | — |
| V16.2 Log content      | UTC ISO metadata, documented JSON streams and credential/body redaction; clock synchronisation and deployed processor correlation need evidence | V16.2.1, V16.2.3, V16.2.5 | V16.2.2, V16.2.4 | — | — |
| V16.3 Security events  | Optional request logging records event, method, route, status, outcome and `request_id`; password sign-in success, credential failure and throttling are separately logged with bounded fields; other authorization/confirmation/validation failures are not individually logged | V16.3.1, V16.3.4 | V16.3.2, V16.3.3 | — | — |
| V16.4 Log protection   | Structured serialisation prevents injection; audit rows are in SQLite; external forwarding is not provided and deployment access controls require operator evidence | V16.4.1 | V16.4.2, V16.4.3 | — | — |
| V16.5 Failure handling | Generic responses, fail-closed external/control failures, transaction rollback and startup error handling; no process-wide last-resort handler for unhandled exceptions was identified | V16.5.1, V16.5.2, V16.5.3 | — | V16.5.4 | — |

## V17 WebRTC

| Section         | Evidence summary                       | Pass | Partial | Gap | N/A                                                                    |
| --------------- | -------------------------------------- | ---- | ------- | --- | ---------------------------------------------------------------------- |
| V17.1 TURN      | No WebRTC/TURN                         | —    | —       | —   | V17.1.1, V17.1.2                                                       |
| V17.2 Media     | No DTLS/SRTP/media server or recording | —    | —       | —   | V17.2.1, V17.2.2, V17.2.3, V17.2.4, V17.2.5, V17.2.6, V17.2.7, V17.2.8 |
| V17.3 Signaling | No WebRTC signaling server             | —    | —       | —   | V17.3.1, V17.3.2                                                       |

## Account Kit authentication amendment (2026-10-26)

The current authentication classifications above were checked against the password-only routes,
Account Kit configuration and pinned Kit release behaviour. Dated security-review documents retain their
original evidence; these current classifications supersede earlier authentication claims. The
changed rows are supported by the following source evidence:

| Controls | Current evidence |
| --- | --- |
| V6.1.2, V6.2.11 | Superseded 2026-11-30: see the amendment below. |
| V6.2.12 | Product routes enforce the shared password length bounds; `apps/backend/config/account_kit.ts` sets no breached-password lookup, and `specs/decisions.md` records its absence. V6.2.4 is superseded by the amendment below. |
| V6.3.7 | Account Kit credential-change notifications are configured in `apps/backend/config/account_kit.ts`; the product exposes password change/reset but no email-change route in `apps/backend/start/routes/auth.ts`. |
| V6.4.6 | Account Kit operator commands are registered in `apps/backend/adonisrc.ts`; `apps/backend/app/services/operator/owner_recovery_service.ts` adds the stopped-server sole-Owner recovery path and audit. The product has no Admin-triggered reset route. |
| V6.8, V7.6.1, V9, V10 | `apps/backend/start/routes/auth.ts` registers password sign-in only: no federation or OAuth callback routes. |
| V7.5.2 | `apps/backend/start/routes/auth.ts` has no session inventory route. V7.3.2 is superseded by the amendment below. |
| V7.4.5 | `DELETE /api/v1/companies/:companyId/members/:userId/sessions` in `apps/backend/start/routes/membership.ts` lets an Owner or Admin end every session of a member they manage. `MemberMutationService.revokeSessions` in `apps/backend/app/services/membership/member_mutation_service.ts` authorises `members:manage` and the Access Control management rule (never yourself or the Owner), calls Account Kit's `authentication.sessions.revokeAllForUser` and writes the `member.sessions.revoke` audit entry in one transaction; view-as mode refuses it. `apps/backend/tests/functional/membership/member_session_revocation.spec.ts` covers the role matrix, the target's next request answering 401, audit rollback, request deduplication and view-as refusal. |
| V7.1.1–V7.1.3 | `apps/backend/config/account_kit.ts` sets a 14-day idle expiry and a 90-day absolute lifetime; it does not configure a concurrent-session cap. Current docs record both expiries but not their risk rationale; unlimited concurrent sessions are allowed with no count-based eviction. No federation exists. |
| CapacityLens configuration with Account Kit 0.17.5 | The package offers optional absolute session expiry, app-authorised session revocation and password screening. CapacityLens configures 14-day sliding idle expiry with a 90-day absolute lifetime, uses the app-authorised revocation for Owner and Admin sign-out everywhere, and enables common, account-email and context screening with breach screening off. |
| V7.5.3 | `@kevinjohn/adonisjs-confirm-action-with-password` binds single-use, five-minute password confirmations to user, Kit session, live credential revision, company, action and intent; host authorization is rechecked through `authorizePasswordConfirmation` in `apps/backend/app/services/auth/password_confirmation_service.ts`, which `apps/backend/config/password_confirmations.ts` hands to the package. |
| V11.3 | `apps/backend/config/encryption.ts` declares AES-256-GCM using `APP_KEY`; no application call site proving which stored data uses it was identified, so the classifications remain Partial. |
| V11.4.1–V11.4.4 | SHA-256 is used for token and intent digests (approved hash and adequate digest length); password scrypt meets the selected OWASP minimum profile (Met); the application does not derive encryption keys from passwords (N/A). |
| V16.3.1, V16.3.3 | `apps/backend/app/middleware/request_logging_middleware.ts` and `apps/backend/app/services/auth/password_sign_in_service.ts` are opt-in and record request completion plus password sign-in success, credential failure and throttling with a shared `request_id`; other authorization/confirmation/validation/Kit failures are not individually logged, so V16.3.3 is Partial. |

## Security hardening amendment (2026-11-30)

| Controls | Current evidence |
| --- | --- |
| V3.4.1 — Pass | `apps/backend/config/shield.ts` sends `max-age=31536000; includeSubDomains` for an HTTPS public URL (`apps/backend/tests/functional/http_contract.spec.ts`). Every supplied HTTPS edge sends exactly one header with that value: `packaging/release/capacitylens.nginx.conf` adds it at its TLS site and drops the backend's copy with `proxy_hide_header`; `packaging/release/Caddyfile.example` and the Compose `caddy` profile in `docker-compose.yml` set it on every response, Caddy's own errors included, and drop the upstream copy with `header_down`. `packaging/release/release-files.test.mjs` and `scripts/release/docker/prepare-container-runtime.test.mjs` assert the configuration; the Caddy error-response behaviour is not exercised by a test. |
| V4.1.1 — Pass | Backend responses carry their content type and charset; the supplied native nginx site (`packaging/release/capacitylens.nginx.conf`) declares `charset utf-8;` for the text it serves, asserted by `packaging/release/release-files.test.mjs`. |
| V6.1.2, V6.2.11 — Pass | `apps/backend/config/account_kit.ts` sets `rejectAccountEmail` and `contextWords` (`capacitylens`, `capacity lens`); `specs/decisions.md` and `specs/docs/security/control-inventories.md` document the rule. `apps/backend/tests/functional/auth/password_sessions.spec.ts` shows the email address, its local part and both product terms refused. |
| V6.2.4 — Pass | `apps/backend/config/account_kit.ts` sets `rejectCommon`, Account Kit's offline bundled common-password list. The current bundled list contains 13,000 entries of at least 8 Unicode code points, matching the product minimum. `apps/backend/tests/functional/auth/password_sessions.spec.ts` shows an eight-character listed password and listed passwords of 16 and 18 code points refused. |
| V7.3.2 — Pass | `SESSION_ABSOLUTE_EXPIRY` (`90d`) in `apps/backend/config/session.ts` is Account Kit's `sessionManagement.absoluteExpiry`. `password_sessions.spec.ts` shows a recently used sign-in refused 90 days after it began and a touch never extending past that deadline. `specs/decisions.md` records the risk rationale: the cap keeps sign-in rare for agency staff who schedule every week while still forcing re-authentication on a device in continuous use. |
| V8.2.2 — Pass | Account Admission 0.3.0 calls `approval.authorize.decide(actor, userId)` in `apps/backend/config/admission.ts` before it looks the account up ([Kevinjohn/oss-adonisjs-account-admission#9](https://github.com/Kevinjohn/oss-adonisjs-account-admission/issues/9), shipped), so `apps/backend/app/services/admission/admission_decision_service.ts` no longer checks authority first. A caller without it is refused with `403` whether or not the account exists; `apps/backend/tests/functional/auth/admission.spec.ts` shows both refusals and an Owner's `404` for a missing account. |
| V13.4.1 — Pass | `specs/docs/self-hosting/install-without-docker.md` keeps the clone's `.git` readable by root alone, or deploys the built tree without it, and `specs/docs/self-hosting/upgrades.md` gives existing native installations the same steps with a check; no runtime code reads Git metadata. |
| V14.2.1 — Pass | Every emailed invitation, password reset and address confirmation link carries its bearer in the `#token=` fragment (`apps/backend/config/account_kit.ts`), which browsers never send to the server; preview and spending read bearers from request bodies. The browser also removes the invitation fragment before preview. |
| V15.1.1 — Pass | `.github/SECURITY.md` sets best-effort remediation targets by severity alongside the acknowledgement target. |
| Package releases of 2026-11-30 — no verdict change | Access Control 0.7.0 runs with `admission: 'required'` in `apps/backend/providers/package_callbacks_provider.ts`, so invitations are refused if Account Admission is not registered. Origin Guard 0.6.0 refuses to start in production with a non-HTTPS extra write origin (`apps/backend/tests/functional/cors_origins.spec.ts`). Masquerade 0.10.0's `masquerade:routes --verify` passes with only the reviewed public and signed-in-person routes outside the view-as guard (`apps/backend/tests/functional/auth/masquerade_routes.spec.ts`). Confirm Action with Password 0.9.0 issues 128-bit random confirmation ids and requires the host policy CapacityLens already supplies. Request Deduplication 0.6.0 verifies its receipt indexes and bounds receipt sizes; SQLite Backup 0.7.0 verifies every ready bundle before pruning. |
| Package releases of 2026-12-02 — no verdict change | Account Admission 0.8.0 lists and decides admissions with `credential: 'live'`: `apps/backend/app/services/admission/admission_decision_service.ts` hands it a callback that rechecks the caller's sign-in through Account Kit's `authentication.currentInTransaction` under the account lock, inside the admission transaction, so a sign-in revoked after the request's gate can neither list nor decide (`apps/backend/tests/functional/auth/admission.spec.ts` answers 401 and records no decision). Account Kit 0.16.0 refuses resending or revoking an expired invitation as not found (`apps/backend/tests/functional/auth/invitations.spec.ts`) and requires an application admit callback for open sign-up. Request Deduplication 0.8.0 requires each operation to select one replay policy; `MemberMutationRequestService` selects `covered-by-access` behind the live `members:manage` check. The account admission, membership, request receipt, password confirmation and verification-token tables now carry their packages' check constraints. |
| Package releases of 2026-12-03 — no verdict change | Account Admission 0.9.0's `defineCommands({ exclude: ['admission:revoke'] })` in `apps/backend/adonisrc.ts` replaces the local command filter; `apps/backend/tests/unit/owner_reset_command.spec.ts` shows `admission:revoke` unregistered and the other Admission commands present. SQLite Backup 0.10.0's `pruneCooperatively()` runs scheduled retention in the server (`apps/backend/providers/backup_provider.ts`), holding the archive lock while it yields between bundle verifications. Request Deduplication 0.9.0 adds `recoverPendingReceipt` for an operator to recover a confirmed orphaned pending receipt; no route or scheduled job calls it. |
| Package releases of 2026-12-06 — V14.2.1 now passes | Account Kit 0.17.0's `createActionUrls` places every link token in the URL fragment, so password reset and address confirmation links no longer carry bearers in their paths; the browser reads them from `location.hash` (`apps/frontend/src/auth/authEntryRoute.ts`). Account Admission 0.10.0 answers each conflict with its own code (`E_ADMISSION_INVALID_TRANSITION`, `E_ADMISSION_INVITATION_ALREADY_RECORDED`, `E_ADMISSION_BOOTSTRAP_APPROVAL_CHANGED`), each shown as the existing refusal sentence. Origin Guard 0.8.0 runs after CORS in `apps/backend/start/kernel.ts`; both trust the same origins, so a refusal is unchanged. Access Control 0.10.0's doctor adds membership and invitation checks; `node ace access-control:doctor` passed every one on a freshly migrated database on 2026-12-06. |
| Package releases of 2026-12-09 — no verdict change | Account Kit 0.17.3, Access Control 0.10.3, Account Admission 0.10.3, Confirm Action with Password 0.12.2 and Masquerade 0.13.3 move together on Account Kit 0.17.3. Account Kit 0.17.3's opt-in `StaleBrowserSessionMiddleware` is not mounted in `apps/backend/start/kernel.ts`, so cookie clearing and sign-in checks are unchanged. Access Control 0.10.3 adds tiered roles; `apps/backend/config/access_control.ts` keeps the linear `accessRoles` tuple, with `owner` alone at the top and demoted to `admin`. Lucid Checked Columns 0.7.2, Lucid Soft Delete 0.9.2, Origin Guard 0.8.1, Request Deduplication 0.10.1 and SQLite Backup 0.11.1 change only peer ranges and build tooling. |

## Input-boundary evidence update (2026-10-10)

Historical input-boundary evidence from 2026-10-10. This evidence predates the Account Kit cutover; current classifications and the 2026-10-26 amendment above supersede authentication-specific claims. The source checks
were made against the applicable [ASVS 5.0.0 release](https://github.com/OWASP/ASVS/tree/v5.0.0_release) and
[Input Validation Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html).

| Controls | Evidence and limit | Assessment boundary |
| --- | --- | --- |
| V1.1, V1.2, V1.3, V2.1–V2.2 | Shared NFC/whitespace normalisation runs before 100-code-point name and 1,000-code-point note limits; strict ordinary-write validation rejects malformed supplied fields while import repair remains separate. React renders text as text and SQLite binds values. | No rich-HTML or dynamic SQL sink was found in the reviewed paths. Valid punctuation remains allowed. |
| V1.4–V1.5, V4.1–V4.2 | AdonisJS BodyParser owns JSON syntax and uses its supported defaults; compiled Vine validators reject invalid supplied values and strip unknown object fields. | Authentication requests use the same framework parser. Duplicate-key, depth, and numeric-range guarantees are not added by the application boundary. |
| V2.3–V2.4, V5.1–V5.2 | Import and batch bodies use the framework parser defaults; server import replacement remains atomic. Approved-domain input is capped at 50 raw entries and 16 KiB UTF-8 before IDNA. | Imported legacy row repair or skipping remains deliberate and reported; malformed JSON cannot replace stored data. |
| V8.1–V8.4 | Scope, relationship, lifecycle, repeat-series and confidential-field pins remain enforced by the server independently of form visibility. | Blind writers may echo redacted or blank hidden fields; the stored confidential value is retained. Existing role and company tests cover these exceptions. |
| V16.2–V16.5 | Parser failures return an allowlisted 400 error; rejected values, passwords and setup secrets are not included in the response. Structured audit/security logging retains its existing redaction and failure policy. | Deployment log retention and external collector controls remain Partial where shown above. |

### Remaining input-related assurance boundaries

The control IDs and classifications in the main tables remain authoritative. The following
Partial/Gap outcomes identify what evidence or separate capability would be needed; these are
not claims that input validation alone completes another control.

| Control IDs and current status | Remaining outcome and evidence owner |
| --- | --- |
| V1.1.1, V1.5.3 — Partial | Maintainers must audit every parser and downstream encoding context, including Account Kit password and recovery request bodies, against the maintained parser contracts; the application scan does not cover `/api/v1/auth/`. |
| V1.3.11 — Partial | Account addresses are validated and handed to structured `nodemailer` fields. The review has not proved every user-controlled SMTP field and transport library behaviour against header injection. |
| V4.1.2 — Partial | The supplied nginx site refuses plain-HTTP `/api/` and `/health/` with `421` and redirects only page requests (`packaging/release/capacitylens.nginx.conf`, asserted by `packaging/release/release-files.test.mjs`). The Caddy example relies on Caddy's automatic redirect, which also redirects API requests, so the control stays Partial until that edge refuses them too. |
| V4.1.3, V4.2.1–V4.2.4 — Partial | Historical 2026-10-10 proxy evidence. Current product routes call Account Kit directly and have no authentication proxy; deployed proxy/Node framing and trusted-forwarding still require deployment evidence. |
| V4.2.5 — Partial | Maintainers must bound constructed outbound URI and header fields against each receiving service's accepted size; transport response limits do not establish that request-side property. |
| V5.2.2 — Partial | Import parses and validates JSON content, while the file chooser's `.json` hint does not enforce extension/content agreement. Maintainers would need an explicit filename and content check for this control. |
| V5.4.1, V5.4.2 — Pass | Current export implementation supersedes the 2026-10-10 download evidence. `apps/backend/app/controllers/company_export_controller.ts` sends role-projected JSON with a fixed `Content-Disposition` filename, `capacitylens-data.json`. The filename has no user input. The browser reads the response and saves a Blob with that same filename. |
| V6.2.12 — Gap | There is no breached-password screening at product password routes; the offline common-password list closes V6.2.4. |
| V6.4.6 — Partial | A host operator can issue a Kit reset link, but an application Admin cannot initiate this flow in the product. |
| V6.3.8 — Partial | Generic messages alone do not prove indistinguishable response codes and timing across sign-in, sign-up and recovery. Maintainers need differential boundary tests and timing assessment. |
| V6.3.3, V6.3.5 — Gap | Password-only access does not meet the multi-factor requirement; suspicious-attempt notices are absent. |
| V6.3.7 — Partial | Account Kit sends notices after password change and reset completion when mail is configured. No email-change route is exposed by the product. |
| V8.2.4 — Gap; V8.4.2 — Partial | Adaptive device/risk authorisation is absent, and action-bound password confirmations cover only the specified sensitive actions. Maintainers would need a separate product decision and enforcement tests to change this scope. |
| V16.2.2, V16.3.2, V16.4.2–V16.4.3 — Partial | Operators must provide clock and external collector/ACL/retention evidence; maintainers would need additional event coverage for successful high-assurance decisions. Local safe-error tests do not prove those deployment controls. |
| V16.5.4 — Gap | The 2026-10-26 source review found no process-wide last-resort handler; `apps/backend/bin/server.ts` catches startup failure only. |
| V16.1.1, V16.2.4 — Partial | The checked-in logging inventory does not establish deployed retention/access or show that the selected log processor can read and correlate each stream. Operators must supply processor and access evidence. |

## Interpretation

CapacityLens supports password sign-in only and has no local multi-factor authentication or breached-password lookup. It therefore does not meet V6.3.3 L2. A Gap in a Level 3-only requirement documents a higher-assurance boundary rather than an L2 failure. Partial/Gap controls remain real limitations, including broader authorisation-event coverage and deployment public-TLS/secret/log/storage evidence.
