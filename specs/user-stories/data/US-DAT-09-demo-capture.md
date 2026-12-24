# US-DAT-09 — Prepare a populated demo for list captures

As a documentation maintainer, I want a disposable demo with enough fictional records to exercise list pagination so that I can capture representative planning and Team access screens.

**Status:** Demo
**Access:** Person running a local checkout with the documented Node and pnpm prerequisites. The launcher prints the demo Owner sign-in.
**Entry:** Run `pnpm run dev:demo:capture` from the installed checkout.
**Documentation:** [Prepare list captures](../../docs/getting-started/try-the-demo.md#prepare-list-captures)
**Source:** [Capture launcher](../../../scripts/dev/dev-demo-capture.mjs), [DemoCaptureService](../../../apps/backend/app/services/demo_capture_service.ts)
**Coverage:** [Capture dataset contract](../../../apps/backend/tests/functional/auth/demo_capture.spec.ts)

## Acceptance criteria

- The launcher first prepares and seeds the ordinary disposable demo, then adds a capture dataset before opening the server. It takes no capture-specific options.
- Sign in as the printed Owner to see populated planning lists, including archives and the enabled external-party list, plus current memberships, admission requests and pending invitations. The additional accounts do not have known passwords and the launcher disables mail transport.
- The capture command refuses production, storage outside the disposable demo path, a missing demo Owner or a second capture on the seeded storage. A failed launcher setup stops startup. Start a fresh launcher to retry.
- Edits survive a browser refresh within one launch. Restarting prepares a fresh disposable database.

## User flow

```mermaid
flowchart TD
  A["Start the capture launcher in the local checkout"] --> B{"Does the terminal print Demo ready?"}
  B -->|No| C["Read the startup error, correct it and start the launcher again"]
  B -->|Yes| D["Open the printed URL and sign in as the demo Owner"]
  D --> E["Navigate populated planning and Team access lists for captures"]
  E --> F["Restart when you need the original capture dataset"]
```
