# US-INS-26 — Install a persistent service with Compose

As a hosting operator, I want to run the published application image with persistent storage so that one agency can use it behind HTTPS.

**Status:** Operator
**Access:** Hosting operator with a supported Linux host, Compose, a public HTTPS address and access to a compatible release image.
**Entry:** Release Compose file and example environment → choose HTTPS setup → start the stack
**Documentation:** [Install with Docker](../../docs/self-hosting/install-with-docker.md) · [Configuration](../../docs/self-hosting/configuration.md)
**Source:** [Compose services](../../../docker-compose.yml) · [Container entrypoint](../../../scripts/release/docker/container-entrypoint.mjs)
**Coverage:** [Entrypoint tests](../../../scripts/release/docker/container-entrypoint.test.mjs)

## Acceptance criteria

- Use the Compose file and example environment for the selected release. Set `CAPACITYLENS_VERSION` to the published image version without the leading `v`, supply a private `APP_KEY` and set `CAPACITYLENS_PUBLIC_URL` to the public HTTPS origin. Configure mail for emailed invitations and password resets. See the [environment settings](../../docs/self-hosting/configuration.md) for all service options.
- Choose the optional `caddy` profile for managed HTTPS on ports 80 and 443, or route an existing HTTPS proxy to the published application port. The default `WEB_BIND_IP` is `127.0.0.1` and `WEB_PORT` is `8080`. Keep the [trusted proxy boundary](US-INS-20-configure-trusted-proxy.md) private.
- Run `docker compose up --detach --wait`, adding `--profile caddy` before `up` when selected. The application runs its database upgrade before starting the server. If startup fails, inspect the service logs and correct the cause before handing over the site. Preserve both database and backup volumes.
- Check readiness through the public address. On first setup, run `docker compose exec capacitylens node ace.js admission:bootstrap <email>` and give the printed link privately to the first Owner. Follow [first-company setup](../navigation/US-NAV-14-company-picker-setup.md).
- Recreating the service keeps the named volumes. Do not remove them during a routine restart or upgrade. [Disposable demo mode](../data/US-DAT-06-seed-and-no-reseed.md) uses separate temporary storage.

## User flow

```mermaid
flowchart TD
  configure["Choose the release and configure the private environment"] --> edge{"Who serves HTTPS?"}
  edge -->|Caddy| managed["Select the Caddy profile"]
  edge -->|Existing proxy| private["Forward to the private application port"]
  managed --> start["Start Compose and wait for startup"]
  private --> start
  start -->|Failed| logs["Inspect logs and configuration, keeping the volumes"]
  start -->|Running| ready["Check readiness through the public address"]
  ready -->|Failed| logs
  ready -->|Ready on first install| setup["Print and privately deliver the first setup link"]
  setup -->|Link unavailable| recover["Follow setup recovery"]
  setup -->|Accepted| company["First Owner creates the company"]
```

## Code flow

```mermaid
flowchart TD
  compose["Compose resolves the image version and public URL"] -->|Missing required value| stop["Stop before service startup"]
  compose -->|Configured| volumes["Mount database and backup volumes and start the application container"]
  volumes --> entry["runContainerEntrypoint takes the non-demo path"]
  entry --> upgrade["runStep runs AppUpgrade before the server"]
  upgrade -->|Failed| fail["Exit with failure without starting the web server"]
  upgrade -->|Succeeded| serve["runServer starts bin/server.js on port 8787"]
  serve --> health["HealthChecksController.ready returns the health report"]
  health -->|503| inspect["Operator checks the service and storage"]
  health -->|200 on first install| setup["Hand off to admission:bootstrap and browser setup"]
```

**Code references:** [Image version](../../../.github/workflows/docker.yml) · [Service environment and volumes](../../../docker-compose.yml) · [runContainerEntrypoint](../../../scripts/release/docker/container-entrypoint.mjs#L107) · [AppUpgrade](../../../apps/backend/commands/app_upgrade.ts) · [Readiness](../../../apps/backend/app/controllers/health_checks_controller.ts) · [Bootstrap and first setup](US-INS-01-install-one-agency.md#code-flow) · [Recover setup](US-INS-24-recover-bootstrap.md)
