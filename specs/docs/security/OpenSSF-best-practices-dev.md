---
title: OpenSSF Baseline self-assessment
description: OpenSSF Baseline assessment from 9 September 2026, with branch-protection evidence updated on 2 November 2026.
---

# Review the OpenSSF Baseline self-assessment

This page records the repository evidence and gaps reviewed for the OpenSSF Baseline Levels 1–3
criteria set identified below. It helps maintainers complete the related public assessment and shows
contributors where stronger controls were still needed at review time. The public
[OpenSSF project record](https://www.bestpractices.dev/projects/14555) remains the authoritative
badge status.

This ledger records answers reviewed against the [`v2026.02.19` criteria](https://www.bestpractices.dev/en/projects/1/baseline-1)
on 9 September 2026. The upstream OSPS Baseline published [`v2026.08.28`](https://baseline.openssf.org/versions/2026-08-28)
on 28 August 2026. This is a dated assessment, not a claim that these criteria match the questionnaire
currently shown by BadgeApp. Before submitting or updating the public assessment, compare it with the
current questionnaire and reconcile changed criteria and controls. **Met** means the repository or its
GitHub configuration supplied evidence at that review.
**Unmet** identifies real work still required. **N/A** includes a reason. This document does not claim
that an unsubmitted level has been awarded.

Branch references and protection evidence were updated on 2 November 2026 for the return to `main`.
GitHub requires pull requests and the `Lint and type-check` status check, including for administrators.
The remaining assessment retains its original review date and recorded answers. The publication
and test notes below distinguish that assessment from the current repository.

## Project information

| Question | Answer |
| --- | --- |
| What is the project's human-readable name? | CapacityLens |
| What does the project do? | CapacityLens is a self-hosted, week-by-week agency capacity scheduler. It shows availability, allocations, time off and over-capacity warnings so agencies can make informed staffing decisions. |
| What is the project URL? | [github.com/Kevinjohn/capacitylens](https://github.com/Kevinjohn/capacitylens) |
| What is the source repository URL? | [github.com/Kevinjohn/capacitylens](https://github.com/Kevinjohn/capacitylens) |
| Which licence covers the project? | `GPL-3.0-or-later`; see [`LICENSE.md`](https://github.com/Kevinjohn/capacitylens/blob/main/LICENSE.md). |
| Which implementation languages are used? | TypeScript, JavaScript, CSS and HTML. BadgeApp may group TypeScript under JavaScript. |
| What is the Common Platform Enumeration name? | None. CapacityLens has no assigned CPE. |
| Are there other relevant comments? | The security set includes a threat model, control inventories, an OWASP ASVS 5.0.0 ledger and a dated verification record. CI includes CodeQL, dependency review, secret scanning, SBOM generation, container scanning and OWASP ZAP. |

## Baseline Level 1

| Control and question | Answer | Evidence or reason |
| --- | --- | --- |
| `OSPS-AC-01.01` — Does access to sensitive repository resources require multi-factor sign-in? | Met | GitHub requires two-factor sign-in for contributors and protects sensitive settings and credentials. Public source remains intentionally readable. |
| `OSPS-AC-02.01` — Are new collaborators assigned the lowest privileges by default or granted access manually? | Met | External contributors have no direct rights and propose changes through forks and pull requests. Repository access is granted explicitly. |
| `OSPS-AC-03.01` — Are direct commits to the primary branch prevented? | Met | The protected `main` default branch accepts changes through pull requests. |
| `OSPS-AC-03.02` — Is deletion of the primary branch protected by an explicit control? | Met | GitHub protection prevents deletion and force pushes to `main`. |
| `OSPS-BR-01.01` — Is untrusted CI metadata validated or safely handled before use? | Met | Workflows do not evaluate contributor-controlled titles, messages or metadata as commands. Shell variables are quoted and permissions are constrained. |
| `OSPS-BR-01.03` — Is untrusted code kept away from privileged CI credentials and assets? | Met | Pull-request analysis uses `pull_request`, not `pull_request_target`; workflows declare permissions and checkouts disable persisted credentials. |
| `OSPS-BR-03.01` — Do official project channels use encrypted transport? | Met | Repository, documentation, support and security links use HTTPS. |
| `OSPS-BR-03.02` — Are distribution channels protected against adversary-in-the-middle attacks? | Met | GitHub distributes source and release tags over HTTPS, and the container images are pulled from GitHub Container Registry over HTTPS. |
| `OSPS-BR-07.01` — Does the project prevent accidental storage of unencrypted secrets in version control? | Met | `.gitignore`, contributor policy, full-history Gitleaks scanning and a validated Gitleaks configuration provide layered controls. |
| `OSPS-DO-01.01` — Do releases have guides for basic functionality? | Met | [User and operator guides](../getting-started/what-is-capacitylens.md) cover setup, use, sign-in, self-hosting and recovery. |
| `OSPS-DO-02.01` — Is defect reporting documented? | Met | [`.github/CONTRIBUTING.md`](https://github.com/Kevinjohn/capacitylens/blob/main/.github/CONTRIBUTING.md) directs ordinary reports to GitHub issues; [`.github/SECURITY.md`](https://github.com/Kevinjohn/capacitylens/blob/main/.github/SECURITY.md) covers vulnerabilities. |
| `OSPS-GV-02.01` — Is there a public mechanism to discuss changes and usage problems? | Met | [Issues](https://github.com/Kevinjohn/capacitylens/issues) and [pull requests](https://github.com/Kevinjohn/capacitylens/pulls) are public, searchable and linkable. |
| `OSPS-GV-03.01` — Is the contribution process documented? | Met | `.github/CONTRIBUTING.md` covers setup, checks, standards, pull requests and sign-off. |
| `OSPS-LE-02.01` — Does the source licence meet the OSI or FSF definition? | Met | `GPL-3.0-or-later` is an OSI-approved free-software licence. |
| `OSPS-LE-02.02` — Do released software assets use an OSI- or FSF-compliant licence? | Met | Released software uses `GPL-3.0-or-later`; `README.md` notes that the licence does not grant trademark rights. |
| `OSPS-LE-03.01` — Is the source licence stored in a standard repository location? | Met | The complete licence is in the root `LICENSE.md` file. |
| `OSPS-LE-03.02` — Is the licence included with released source or alongside release assets? | Met | GitHub source releases contain the root `LICENSE.md` file. |
| `OSPS-QA-01.01` — Is the authoritative repository publicly readable at a stable URL? | Met | The [GitHub repository](https://github.com/Kevinjohn/capacitylens) is public and authoritative. |
| `OSPS-QA-01.02` — Does version control publicly record changes, authors and dates? | Met | The public Git history records content, authorship and timestamps. |
| `OSPS-QA-02.01` — Does the repository list its direct language dependencies? | Met | Workspace `package.json` files declare direct dependencies and `pnpm-lock.yaml` resolves the complete graph. |
| `OSPS-QA-04.01` — Are all constituent repositories documented when the project uses several? | N/A | CapacityLens is a single repository containing the application, shared package, server, documentation and deployment configuration. |
| `OSPS-QA-05.01` — Does version control exclude generated executable artifacts? | Met | Builds, executable application artifacts and the documentation site are generated by CI; none is committed. |
| `OSPS-QA-05.02` — Does version control exclude unreviewable binary artifacts? | Met | No compiled libraries or application executables are committed. Images are documentation and interface assets, which this control excludes. |
| `OSPS-VM-02.01` — Does the documentation identify a security reporting contact or route? | Met | `.github/SECURITY.md` links directly to GitHub Private Vulnerability Reporting and defines a safe fallback. |

## Baseline Level 2

| Control and question | Answer | Evidence or reason |
| --- | --- | --- |
| `OSPS-AC-04.01` — Do CI jobs without explicit permissions receive least privilege by default? | Met | Workflows set top-level read-only permissions and elevate individual jobs only where required. |
| `OSPS-BR-02.01` — Does every official release have a unique identifier? | Met | Releases use Semantic Versioning tags, including explicit prerelease identifiers. |
| `OSPS-BR-04.01` — Does every release describe functional and security changes? | Met | [GitHub release notes](https://github.com/Kevinjohn/capacitylens/releases) provide human-readable changes and security entries. |
| `OSPS-BR-05.01` — Does the build use standard tooling to obtain dependencies? | Met | pnpm reads the workspace manifests and exact lockfile. |
| `OSPS-BR-06.01` — Are release assets signed or represented in a signed manifest containing hashes? | Unmet | The current tag workflow publishes two container images and has no signing or attestation step. The older [v0.75.0-alpha.1 archive](https://github.com/Kevinjohn/capacitylens/releases/tag/v0.75.0-alpha.1) carried its own checksum and provenance. |
| `OSPS-DO-06.01` — Is dependency selection, retrieval and tracking documented? | Met | [`.github/CONTRIBUTING.md`](https://github.com/Kevinjohn/capacitylens/blob/main/.github/CONTRIBUTING.md) documents pnpm-based setup and validation; the root manifest, lockfile and Dependabot configuration track dependencies. |
| `OSPS-DO-07.01` — Are build instructions and prerequisites documented? | Met | The README and `.github/CONTRIBUTING.md` specify Node 24, pnpm, installation, development and complete validation commands. |
| `OSPS-GV-01.01` — Are members with access to sensitive resources listed? | Met | [`.github/CONTRIBUTING.md`](https://github.com/Kevinjohn/capacitylens/blob/main/.github/CONTRIBUTING.md#pull-requests) names the sole maintainer (`@Kevinjohn`) who holds merge, release, repository-settings and private vulnerability-report access. |
| `OSPS-GV-01.02` — Are project roles and responsibilities documented? | Met | `.github/CONTRIBUTING.md` records the single-maintainer review and release model. |
| `OSPS-GV-03.02` — Does the contributor guide define acceptable contributions? | Met | `.github/CONTRIBUTING.md` defines scope, coding, testing, security, submission and DCO requirements. |
| `OSPS-LE-01.01` — Must contributors assert legal authority for every commit? | Met | Contributor commits require DCO sign-off, documented in `.github/CONTRIBUTING.md` and checked by CI. |
| `OSPS-QA-03.01` — Must automated status checks pass or be explicitly bypassed before `main` accepts a commit? | Met | Branch protection requires pull requests and the `Lint and type-check` status check; admins are subject to the rule. |
| `OSPS-QA-06.01` — Does CI run an automated test suite before every commit is accepted? | Unmet | Pull requests now run selected tests and CodeQL checks for applicable code changes. The full application and browser suites are separate from the universally required merge check. [Test workflow policy](https://github.com/Kevinjohn/capacitylens/blob/main/.github/CONTRIBUTING.md#before-opening-a-pull-request). |
| `OSPS-SA-01.01` — Does design documentation describe system actors and actions? | Met | The [account-boundary design](https://github.com/Kevinjohn/capacitylens/blob/main/specs/docs/decisions/account-boundary.md) and [threat model](threat-model.md) describe people, trust boundaries, components and operations. |
| `OSPS-SA-02.01` — Are the released software's external interfaces documented? | Met | Self-hosting, password sign-in, SMTP configuration, account-boundary and test references describe browser, HTTP, configuration and persistence interfaces. |
| `OSPS-SA-03.01` — Has the project performed a security assessment? | Met | The ASVS ledger, threat model and control inventories identify likely and high-impact risks. |
| `OSPS-VM-01.01` — Is there a coordinated-disclosure policy with a response timeframe? | Met | `.github/SECURITY.md` requests private reports, targets acknowledgement within five working days and explains validation, repair and advisory publication. |
| `OSPS-VM-03.01` — Can reporters contact the project privately about vulnerabilities? | Met | GitHub Private Vulnerability Reporting is the primary documented route. |
| `OSPS-VM-04.01` — Will discovered vulnerabilities be published publicly? | Met | `.github/SECURITY.md` commits to publishing an advisory after a patched release; release notes record relevant fixes. |

Level 2 is not currently claimable because `OSPS-QA-06.01` remains unmet.

## Baseline Level 3

| Control and question | Answer | Evidence or reason |
| --- | --- | --- |
| `OSPS-AC-04.02` — Does each CI job receive only the permissions it needs? | Met | Workflows declare minimal permissions; package write rights are limited to the image publication job that consumes them. |
| `OSPS-BR-01.04` — Is trusted collaborator input sanitized before CI uses it? | Met | Manual release input is treated as an existing tag, passed as a quoted value and resolved by GitHub checkout rather than evaluated as shell code. |
| `OSPS-BR-02.02` — Is every release asset associated with a unique release identifier? | Met | Source is identified by its release tag, and the published images carry the same version tag. |
| `OSPS-BR-07.02` — Is there a policy for storing, accessing and rotating secrets? | Met | Security inventories, self-hosting configuration and incident guidance define storage boundaries, access expectations and rotation steps for `APP_KEY` and SMTP credentials. |
| `OSPS-DO-03.01` — Are there user instructions for verifying release integrity and authenticity? | Unmet | The current container release workflow does not attest images and the current guide has no image verification command. Use the instructions for a specific older archive to verify that archive. |
| `OSPS-DO-03.02` — Do verification instructions identify the expected release author or process? | Unmet | Consumer-facing documentation does not name an expected release identity. |
| `OSPS-DO-04.01` — Is each release's support scope and duration documented? | Met | `.github/SECURITY.md` states that only the latest release and current `main` are supported; [Open source and contributing](../open-source.md) defines the available support routes. |
| `OSPS-DO-05.01` — Does documentation say when releases stop receiving security updates? | Met | `.github/SECURITY.md` states that older releases may not receive fixes once superseded. |
| `OSPS-GV-04.01` — Must collaborators be reviewed before receiving escalated access? | Unmet | The repository has one maintainer and does not define an enforceable vetting and approval policy for sensitive access. |
| `OSPS-QA-02.02` — Are compiled release assets delivered with an SBOM? | Unmet | The current container workflow publishes images without an SBOM. The security workflow generates a source SBOM on `main`. The earlier v0.75.0-alpha.1 archive has a separate SPDX asset. |
| `OSPS-QA-04.02` — Do all repositories in a multi-repository release enforce equivalent security requirements? | N/A | CapacityLens releases are built from one repository. |
| `OSPS-QA-06.02` — Is it documented when and how tests run? | Met | `.github/CONTRIBUTING.md` and the [test reference](../reference/how-it-is-tested.md) describe local commands, CI jobs, coverage expectations and affected-risk checks. |
| `OSPS-QA-06.03` — Must major changes add or update automated tests? | Met | `.github/CONTRIBUTING.md` requires tests that fail without a behaviour change and names extra threat-oriented suites for sensitive changes. |
| `OSPS-QA-07.01` — Does every change require approval from a human other than its author? | Unmet | CapacityLens currently has one active maintainer and branch protection deliberately requires no non-author approval. |
| `OSPS-SA-03.02` — Has the project performed threat modelling and attack-surface analysis? | Met | The [threat model](threat-model.md), attack inventory and ASVS ledger cover trust boundaries, critical paths, threats and mitigations. |
| `OSPS-VM-04.02` — Are non-exploitable component findings accounted for in VEX documents? | Unmet | The project produces SBOMs and reviews dependency findings but does not publish a VEX feed. |
| `OSPS-VM-05.01` — Is there a documented remediation threshold for dependency and licence findings? | Unmet | CI has audit and vulnerability thresholds, but one public policy does not yet define both vulnerability and licence remediation thresholds. |
| `OSPS-VM-05.02` — Must applicable composition-analysis violations be resolved before release? | Unmet | Security scans run on `main` and on demand, but the image release workflow does not enforce a documented SCA decision gate before publication. |
| `OSPS-VM-05.03` — Is every change automatically checked against dependency policy and blocked on violations? | Unmet | Dependency checks are not currently a required pre-merge status on every change. |
| `OSPS-VM-06.01` — Is there a documented remediation threshold for static-analysis findings? | Unmet | CodeQL runs on every pull request, but the public policy does not yet define severity and remediation-time thresholds. |
| `OSPS-VM-06.02` — Is every change statically analyzed and blocked on unsuppressed security violations? | Unmet | CodeQL analyses each pull request, but its result is not currently a required branch-protection check. |

Level 3 is not currently claimable. The unmet controls above are the executable improvement queue;
they should only be changed to **Met** after the policy, enforcement and consumer evidence land.

## Keep the record current

Review this page whenever branch protection, release publication, security policy or CI behaviour
changes. Update the public BadgeApp answers separately: repository documentation is evidence, not a
substitute for the public self-certification.

The control summaries are derived from the OpenSSF Best Practices Badge Baseline criteria and are
published here with attribution to David A. Wheeler and the OpenSSF Best Practices Badge
contributors under the Community Data License Agreement – Permissive 2.0.
