# Versioning and changelog

DALI uses [Semantic Versioning 2.0.0](https://semver.org/) and [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/). The root, API and web package versions are a single product version and must match the lockfile. `0.0.1` establishes the first tracked development version; it is not a claim that a release has been published.

Every PR targeting `main` must increase the version once relative to its current base. Pick the increment based on the final scope:

- **Patch** (`0.0.1` → `0.0.2`): fixes, maintenance, documentation, tests, and other limited changes.
- **Minor** (`0.0.1` → `0.1.0`): substantial functionality or a completed feature that remains compatible with existing users and data. Reset the patch number to zero.
- **Major** (`0.1.0` → `1.0.0`): an explicitly requested major version or an unambiguously huge milestone. Reset minor and patch to zero. If it is unclear whether work merits a major version, ask the maintainer before choosing it.

Pre-1.0 versions still follow this project policy; a major increment is not automatic at a particular milestone. Do not invent a release or release date merely because a PR changes the development version. Document changes under `Unreleased` in `CHANGELOG.md` using the relevant Added, Changed, Deprecated, Removed, Fixed, or Security category. At an actual release, move the shipped entries into a dated version section and leave a new Unreleased section above it. Existing development releases continue to use their immutable commit-based tags.

For each PR, update `version` in the root, `apps/api/package.json`, `apps/web/package.json`, and matching entries in `package-lock.json`. The API OpenAPI version comes from the API package version. Run `npm run check:version -- origin/main` after fetching main. The PR check ensures the four files agree and the version is exactly one patch, minor, or major increment; reviewers still decide whether the selected scope and any major-version approval are appropriate. If main advances, refresh the PR's version and changelog entry before merging.
