# US-INS-25 — Verify and unpack a Linux release

As a hosting operator, I want to verify the pre-built archive for my server so that I can prepare a release without building it on the production host.

**Status:** Operator
**Access:** Hosting operator with a supported Linux host, Node 24 and permission to prepare the installation directory.
**Entry:** GitHub Releases → select a release with Linux archives → download the matching archive and checksum list
**Documentation:** [Native installation](../../docs/self-hosting/install-without-docker.md#clone-install-and-build)
**Source:** [Release tarballs](../../../.github/workflows/release-tarballs.yml) · [Archive builder](../../../scripts/release/build-release-archive.mjs)
**Coverage:** [Archive layout and checksums](../../../scripts/release/build-release-archive.test.mjs)

## Acceptance criteria

- Choose the exact release tag, including its initial `v` and any prerelease suffix. Match the host architecture to `x64` or `arm64`. Both choices are explicit.
- Download `capacitylens-<version>-linux-<arch>.tar.gz` (omit the tag’s leading `v`) and `SHA256SUMS.txt` from that release. Check the matching entry with `sha256sum --check`. If an asset or matching entry is missing, the check fails or the host does not match, stop. Obtain the right files or use the tagged source build.
- Extract the verified archive into a prepared release directory. It includes the compiled server and web app, production dependencies and service templates. Keep the environment, database and backups outside it. Extraction does not configure or start a service.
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

## Code flow

```mermaid
flowchart TD
  build["Release tarballs builds the app and deploys production dependencies per architecture"] --> pack["buildReleaseArchive stages the runtime and templates"]
  pack --> digest["Write the tarball and its SHA-256 file"]
  digest --> smoke["Verify digest, extract, check files and run Ace help"]
  smoke -->|Failure| halt["No publication from this run"]
  smoke -->|Untagged smoke build| halt
  smoke -->|Release tag| gate["require-release-validation checks the tag run"]
  gate -->|Failed| halt
  gate -->|Passed| sums["Combine and check SHA256SUMS.txt"]
  sums -->|Failed| halt
  sums -->|Passed| publish["Attach both archives and the checksum list to the release"]
  publish --> verify["Operator selects the matching file and checks its digest"]
  verify -->|Mismatch or missing| stop["Leave the service untouched"]
  verify -->|Match| extract["Extract and hand off to installation or upgrade"]
```

**Code references:** [Build and publication](../../../.github/workflows/release-tarballs.yml) · [releaseArchiveName and buildReleaseArchive](../../../scripts/release/build-release-archive.mjs) · [Release validation](../../../scripts/release/require-release-validation.mjs) · [First start](US-INS-01-install-one-agency.md#code-flow) · [Upgrade](US-INS-04-upgrade-release.md#code-flow)
