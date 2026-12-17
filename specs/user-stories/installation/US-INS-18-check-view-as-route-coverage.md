# US-INS-18 — Check View as member route coverage

As a maintainer, I want to check which routes use the View as member guard so that I can identify route registrations that need access review.

**Status:** Operator

**Access:** Maintainer with an application environment that can boot the backend and its router.

**Entry:** `node ace masquerade:routes`

**Documentation:** [View as member route verification evidence](../../docs/security/owasp-asvs-5.0.0.md#security-hardening-amendment-2026-11-30)

**Source:** [Masquerade routes command v0.13.5](https://github.com/Kevinjohn/oss-adonisjs-masquerade/blob/v0.13.5/commands/routes.ts)

**Coverage:** [CapacityLens route-coverage tests](../../../apps/backend/tests/functional/auth/masquerade_routes.spec.ts#L114-L123)

## Acceptance criteria

| Input                       | Control                                    | Required/default/conditions                                                                           |
| --------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `--verify`                  | Boolean flag                               | Optional. Enables coverage checks that fail on routes requiring review. Omit for the route inventory. |
| `--allow-outside-effective` | String flag (repeat for additional values) | Only valid with `--verify`. Accepts a reviewed route by exact domain, methods and pattern.            |

- The report classifies the registered routes by effective guard and relevant markers. CapacityLens verifies it against the explicit set of reviewed public and signed-in-person routes outside the View as member guard.
- Findings produce exit status 1. Passing the route-registration check establishes the registered guard wiring. Runtime authorization and mutation behavior have their own tests.

## User flow

```mermaid
flowchart TD
  RUN["Run masquerade:routes"] --> OPTION{"Verify route classification?"}
  OPTION -->|No| REPORT["Read the current guard and marker inventory"]
  OPTION -->|Yes| VERIFY["Supply reviewed exclusions by exact route identity if needed"]
  VERIFY -->|Findings| ERR["Review the reported routes and exit status 1"]
  VERIFY -->|Pass| PASS["Review the verified registration report"]
```

## Code flow

```mermaid
flowchart TD
  CLI["RoutesCommand.run checks that allow-outside-effective requires verify"] -->|Invalid combination| ERROR["Print error and exit 1"]
  CLI -->|Valid| ROUTER["Resolve registered guard wiring and commit router definitions"]
  ROUTER --> ANALYZE["analyzeRouteCoverage classifies effective guards and markers"]
  ANALYZE -->|Verification findings or Account Kit route verification fails| FAIL["Print report and findings; exit 1"]
  ANALYZE -->|No findings| REPORT["Print route report"]
```

**Code references:** [RoutesCommand.run v0.13.5](https://github.com/Kevinjohn/oss-adonisjs-masquerade/blob/v0.13.5/commands/routes.ts) · [Package registration](../../../apps/backend/adonisrc.ts#L38) · [CapacityLens verification exclusions](../../../apps/backend/tests/functional/auth/masquerade_routes.spec.ts#L114-L123)
