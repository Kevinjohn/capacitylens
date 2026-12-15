# Governance

CapacityLens is currently a maintainer-led project.

## Maintainers and sensitive access

- Kevinjohn Gallagher (GitHub: [@Kevinjohn](https://github.com/Kevinjohn)) is the project maintainer
  and repository administrator. This role holds merge, release, repository-settings and private
  vulnerability-report access.

No other project member currently holds sensitive repository access. Changes to this list and to
the responsibilities attached to access are recorded here.

The maintainer sets product direction, reviews pull requests, manages releases and handles the
security response. Decisions are guided by the documented product boundary, user safety,
maintainability and evidence from tests or real use. Discussion is welcome; merge authority remains
with the maintainer while the community is small.

Every implementation, design or investigation plan is documented as a GitHub issue rather than a
standalone planning or ideation Markdown file in the repository. A proposal should explain the user
problem, why it fits the deliberate scope, migration and security impact, and the smallest viable
implementation. Accepted architectural constraints are recorded in `specs/decisions.md`.

Opening a pull request proposes a change; it does not authorise the change to be merged. A request or
agreement to create a pull request is likewise not permission to merge it. Every pull request remains
open until the maintainer gives explicit merge authorisation for that specific pull request after
reviewing the available evidence.

Contributors who demonstrate sustained, constructive work may be invited to triage issues or review
changes. Any future expansion of maintainer rights and the process for removing them will be
recorded here publicly.

Releases follow Semantic Versioning. Before 1.0, minor versions may contain breaking changes, which
must be called out in the release notes with migration instructions.

Conflicts of interest—especially changes that benefit a hosted offering at the expense of
self-hosters—should be disclosed. The open-source application remains usable independently; hosted
billing and deployment wrappers are outside this repository.
