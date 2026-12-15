# US-INS-20 — Configure trusted proxy networking

As a hosting operator, I want to connect CapacityLens to my HTTPS proxy so that the application can distinguish clients while keeping the application listener private.

**Status:** Operator
**Access:** Hosting operator with access to the CapacityLens environment, edge proxy and listener firewall.
**Entry:** Set the proxy trust and listener environment, restart the service and check health through the edge.
**Documentation:** [TLS and networking](../../docs/self-hosting/tls-and-networking.md)
**Source:** [Environment validator](../../../apps/backend/start/env.ts), [HTTP configuration](../../../apps/backend/config/app.ts)
**Coverage:** [Forwarded-header contract](../../../apps/backend/tests/functional/http_contract.spec.ts) · [API request budgets](../../../apps/backend/tests/functional/auth/native_auth_limits.spec.ts)

## Acceptance criteria

| Setting                                 | Control            | Required/default/conditions                                                                                                                                                                                                                                                                                  |
| --------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `CAPACITYLENS_TRUST_PROXY_HEADERS`      | Environment value  | Optional. Unset, empty, `false` or `0` disables forwarding trust. `true` or `1` uses framework loopback trust. `private` trusts loopback and private-network peers. A comma-separated list accepts literal IPv4 or IPv6 addresses and valid CIDR ranges with nonzero prefixes. Invalid values stop startup.  |
| `APP_URL` and `CAPACITYLENS_PUBLIC_URL` | Environment values | `APP_URL` is required. `CAPACITYLENS_PUBLIC_URL` is optional and falls back to `APP_URL`. Set both to the same exact HTTPS origin served by the edge.                                                                                                                                                        |
| `HOST` and `PORT`                       | Environment values | Required host and numeric port. Use loopback for a same-host proxy. For a separate host or container, bind on an interface the proxy can reach over the private network and configure the firewall to restrict access to the proxy. The packaged Compose stack selects `private` on its private API network. |

- Keep the proxy-to-app HTTP hop on a private network. Configure the edge to preserve the original host and overwrite forwarded client addresses.
- When signed out, API requests use the forwarded address only through a trusted peer. Otherwise the direct peer address applies. Signed-in requests count against the signed-in user across client addresses, including in view-as mode.
- Check **/health/live** and **/health/ready** via the intended edge. If startup reports an invalid trust value, correct it and restart. For health failures, follow [the monitoring journey](US-INS-02-monitor-service-and-backups.md).

## User flow

```mermaid
flowchart TD
  A["Choose where the HTTPS proxy will run"] --> B["Set the public origin, private listener and proxy trust"]
  B --> C["Restrict listener access and restart CapacityLens"]
  C --> D{"Does the service start?"}
  D -->|No| E["Read the startup error and correct the setting"]
  E --> B
  D -->|Yes| F["Check liveness and readiness through the edge"]
  F -->|Healthy| G["Use the HTTPS application"]
  F -->|Failed| H["Investigate service, proxy or network health"]
```

## Code flow

```mermaid
flowchart TD
  A["Env.create validates CAPACITYLENS_TRUST_PROXY_HEADERS with parseProxyTrust"] --> B{"Is the value valid?"}
  B -->|No| C["Throw the environment error during startup"]
  B -->|Yes| D["trustedProxies selects deny-all, framework loopback, isPrivatePeer or the proxy-addr matcher"]
  D --> I{"Is the API request signed in?"}
  I -->|Yes| J["requestActorKey hashes the signed-in user ID"]
  I -->|No| E{"Does HTTP trust the forwarding peer?"}
  E -->|Yes| F["AdonisJS resolves the client address from the trusted forwarding chain"]
  E -->|No| G["AdonisJS uses the direct peer address"]
  F --> H["The limiter passes request.ip to requestClientKey"]
  G --> H
```

**Code references:** [Environment validator](../../../apps/backend/start/env.ts) · [HTTP trust matcher](../../../apps/backend/config/app.ts) · [Public origin resolution](../../../apps/backend/config/public_origin.ts) · [Rate limiter](../../../apps/backend/start/limiter.ts) · [Compose environment and listener](../../docker-compose.yml)
