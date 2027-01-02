# US-INS-25 — Verify and unpack a Linux release

As a hosting operator, I want to verify the pre-built archive for my server so that I can prepare a release without building it on the production host.

**Status:** Operator
**Access:** Hosting operator with a supported Linux host, Node 24 and permission to prepare the installation directory.
**Entry:** GitHub Releases → select a release with Linux archives → download the matching archive and checksum list
**Documentation:** [Native installation](../../docs/self-hosting/install-without-docker.md#2-install-from-a-pre-built-release-tarball-recommended)
**Source:** [Release tarballs](../../../.github/workflows/release-tarballs.yml) · [Archive builder](../../../scripts/release/build-release-archive.mjs)
**Coverage:** [Archive layout, identity and checksums](../../../scripts/release/build-release-archive.test.mjs) · [Publication checks](../../../scripts/release/publish-release-archives.test.mjs) · [Installed service check](../../../scripts/release/smoke-systemd.mjs)

## Acceptance criteria

- Choose the exact release tag, including its initial `v` and any prerelease suffix. Match the host architecture to `x64` or `arm64`. Both choices are explicit.
- Download `capacitylens-<version>-linux-<arch>.tar.gz` (omit the tag’s leading `v`) and `SHA256SUMS.txt` from that release. Check the matching entry with `sha256sum --check`. If an asset or matching entry is missing, the check fails or the host does not match, stop. Obtain the right files or use the tagged source build.
- Extract the verified archive into a prepared release directory. It includes the compiled server and web app, production dependencies and service templates. `RELEASE.json` names the version, architecture and commit, and **Diagnostics** shows the same commit as its build revision. Keep the environment, database and backups outside it. Extraction does not configure or start a service.
- A published archive never changes. If a release needs different files, it gets a new version.
- Continue with [installation](US-INS-01-install-one-agency.md) or the [compatible upgrade procedure](US-INS-04-upgrade-release.md). Do not apply a fresh-install beta to an older database.

## User flow

```mermaid
flowchart TD
  choose["Choose a release and Linux architecture"] --> available{"Both assets available?"}
  available -->|No| stop["Stop and select a compatible release or build from source"]
  available -->|Yes| check["Check the archive against the matching checksum"]
  check -->|Missing entry or mismatch| stop
  check -->|Match| unpack["Extract into a separate release directory"]
  unpack -->|Failure| retry["Discard the incomplete copy and retry"]
  unpack -->|Success| next["Configure the new service or follow the upgrade procedure"]
```
