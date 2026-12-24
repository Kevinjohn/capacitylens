# US-NAV-23 — Respect reduced-motion preference

As a person who prefers reduced motion, I want interface animations and transitions shortened so that movement is less distracting.

**Status:** Current
**Access:** All users; follows the operating system's `prefers-reduced-motion: reduce` setting.
**Entry:** Operating system or browser accessibility setting; no CapacityLens control.
**Documentation:** No user guide covers this browser-level behavior.
**Source:** [index.css](../../../apps/frontend/src/index.css)

## Acceptance criteria

- When reduced motion is requested, CSS animation and transition durations are reduced to `0.01ms`, animation iteration count is limited to one, and the normal appearance setting remains independent. When the OS preference is not set, this override does not apply.

## User flow

```mermaid
flowchart TD
  preference["Enable reduced motion in the operating system"] --> app["Use CapacityLens with reduced animation and transition movement"]
  unset["Leave the operating-system preference off"] --> normal["CapacityLens uses its normal motion styles"]
```
