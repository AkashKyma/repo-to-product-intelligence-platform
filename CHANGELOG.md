# Changelog

## [PAP-457] - 2026-06-23

### Fixed

- Documented the reported post-analysis failure where users hit a `404` / `Report not found` page after a repository analysis had already been generated.
- Documented that report recovery now uses browser-side caching in addition to server-local runtime storage.
- Clarified that history now merges runtime-stored reports with browser-cached reports when available.
- Clarified that report details can recover from browser cache when runtime-local server storage disappears between requests.
- Updated setup/run guidance to explicitly include `npm install` before development and production commands.

### Verified

- Confirmed Grunt implementation commit exists: `dcbd4b8 feat(pap-457): implement Check once its Not Able to Do Any things Why Its Fall`
- Confirmed PAP-457 implementation adds browser cache helpers, history/report client recovery flows, and graceful persistence fallbacks.
- Confirmed documentation handoff now explains why the issue happens in ephemeral or instance-rotating deployments.

## [PAP-456] - 2026-06-23

### Fixed

- Documented the production failure reported in the ticket: `Unable to clone repository. Confirm the repo is public and reachable. spawn git ENOENT`.
- Documented that repository analysis now falls back when the runtime cannot spawn the `git` binary.
- Updated setup guidance so `git` is treated as optional for deployments that rely on the fallback path.
- Clarified release-readiness expectations for environments where public GitHub access works but local cloning is unavailable.

### Verified

- Confirmed Grunt implementation commit exists: `910e555 feat(pap-456): add GitHub API fallback for repository analysis`
- Confirmed the ticket-reported runtime error is the `spawn git ENOENT` clone failure.
- Confirmed README and handoff docs now describe the fallback behavior and deployment implications.

## [PAP-455] - 2026-06-23

### Fixed

- Documented the runtime storage fix for the analyzer deployment failure: `ENOENT: no such file or directory, mkdir '/var/task/.tmp'`.
- Updated release and setup guidance to reflect that runtime files now use an OS temp directory or `RUNTIME_STORAGE_DIR` instead of a deployment-bundle path.
- Clarified how cloned repositories and saved reports behave in serverless deployments such as Vercel.

### Verified

- Confirmed Grunt implementation commit exists: `65dea4f feat(pap-455): implement Its Not Work check Once there is Some issue fix it`
- Confirmed the reported failure is tied to `/var/task/.tmp` in the ticket artifact.
- Confirmed built server output references runtime-safe temp storage logic rooted in `os.tmpdir()` with optional `RUNTIME_STORAGE_DIR` override.

## [PAP-453] - 2026-06-23

### Added

- README coverage for the Repository Analyzer MVP, including setup, run instructions, routes, storage, and release-readiness notes.
- Documentation of the implemented repo-to-product-intelligence-platform workflow: GitHub URL submission, repository scan, technical/commercial report generation, and saved report history.
- Deployment handoff artifacts for automated PR completion.

### Verified

- Confirmed Grunt implementation commit exists: `824ed81 feat(pap-453): implement repo-to-product-intelligence-platform`
- Confirmed `npm test` passes.
- Confirmed `npm run build` passes.
