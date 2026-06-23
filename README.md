# repo-to-product-intelligence-platform

Repository Analyzer MVP for PAP-453, with PAP-455 deployment hardening, PAP-456 clone-failure recovery, and PAP-457 report recovery hardening. This app takes a public GitHub repository URL, analyzes deterministic repository signals, and produces a structured technical + commercial intelligence report that stays usable across constrained runtime environments.

## What was built for PAP-457

PAP-457 addresses the "Report not found" failure reported after a repository analysis completed successfully but the generated report could not be reopened later in the same browser session.

Reported failure shape:

```text
404

Report not found

That analysis report is missing or has not been generated in this local environment yet.
```

### Why it was falling over

The analyzer already stored reports on local server-side disk. That works in stable local environments, but it becomes fragile in serverless or instance-rotating deployments where:

- the analysis request is handled by one runtime instance
- the follow-up report page request lands on a different instance
- the local report JSON no longer exists on the second instance
- the UI then renders a hard 404 even though the user just generated the report

### What PAP-457 changed

The implementation now adds browser-side report caching and client-side recovery for generated analyses.

What this means:

- the analyze flow now caches the full generated report in the browser before redirecting
- the history page merges server-stored reports with browser-cached reports
- the report details page can recover a report from browser cache if server storage no longer has it
- the server-side report persistence helpers fail gracefully instead of crashing the history/report views when local storage is unavailable
- users are less likely to lose access to a freshly generated report in ephemeral deployment environments

### User-visible outcome

For the same kind of project/reference repo mentioned in the ticket, the app should now still show the generated analysis in these cases:

- the repository URL analysis succeeded
- the report was generated in the current browser
- the backing runtime storage disappeared or rotated before the report page/history page was opened again

If both server storage and browser cache are unavailable, the app now shows a clearer recovery-oriented missing-report state instead of depending only on server-local storage.

## What was built for Check once and fix it Properly (PAP-456)

PAP-456 fixes the reported runtime failure:

```text
Unable to clone repository. Confirm the repo is public and reachable. spawn git ENOENT
```

The analyzer previously depended on the system `git` binary being present at runtime. In environments where `git` is missing, repository analysis failed before any report could be generated.

The implementation now supports a GitHub API fallback path so analysis can continue when direct cloning is not available.

What this means:

- the app still attempts normal repository cloning when `git` is available
- if the runtime cannot spawn `git`, analysis falls back to GitHub-hosted repository metadata/content access
- users can still generate structured reports for public repositories in constrained/serverless deployments
- the UI remains explorable and the feature fails less often in production environments

## What was fixed for PAP-455

PAP-455 addressed the earlier deployment failure:

```text
ENOENT: no such file or directory, mkdir '/var/task/.tmp'
```

The analyzer previously depended on a deployment-host path that is not safe across serverless environments. The implementation now uses runtime-safe temporary storage rooted at the operating system temp directory, with an optional override via `RUNTIME_STORAGE_DIR`.

Operationally:

- cloned repositories are stored under an OS temp location instead of `/var/task/.tmp`
- saved reports are written to the same runtime-safe storage root
- deployments such as Vercel/serverless environments can create the needed directories at runtime
- operators can explicitly control the storage root with `RUNTIME_STORAGE_DIR`

## What was built for PAP-453

Phase 1 delivers the analyzer workflow described in the ticket:

- submit a public GitHub repository URL
- analyze the repository server-side
- detect stack signals such as languages, frameworks, testing tools, deployment surfaces, and manifests
- infer architecture shape, product features, dependency/operational risks, and complexity
- generate a commercial assessment with market category, buyers, monetization ideas, moat signals, and effort estimate
- save reports locally for later review
- browse prior runs in a report history view

## Implemented user flow

1. Open the home page
2. Paste a GitHub repository URL
3. Submit for analysis
4. Review the generated report page
5. Revisit prior analyses from `/history`
6. If server-side local storage disappears, recover recent reports from browser cache when available

## Routes

- `/` — analyzer landing page and repository submission form
- `/history` — previously saved analysis reports, merged with browser-cached reports when available
- `/reports/[reportId]` — detailed technical and commercial report with browser-cache recovery
- `/api/analyze` — POST endpoint to run analysis
- `/api/history` — GET endpoint for recent reports
- `/api/reports/[reportId]` — GET endpoint for a saved report
- `/api/health` — health check endpoint

## Setup

### Prerequisites

- Node.js 22+ recommended
- npm
- outbound network access to public GitHub resources
- optional: `git` available on PATH for direct repository cloning

### Install

```bash
npm install
```

### Environment

No required secrets are needed for the MVP.

Optional environment values:

- `ANALYSIS_MAX_FILES` — cap the number of scanned files during repository analysis
- `KEEP_CLONES=true` — keep cloned repositories under the runtime temp storage for debugging
- `RUNTIME_STORAGE_DIR` — override the default runtime storage root used for reports and cloned repositories

A sample env file is included:

```bash
cp .env.example .env.local
```

## How to run

### Development

```bash
npm install
npm run dev
```

Then open `http://localhost:3000`.

### Production build

```bash
npm install
npm run build
npm run start
```

### Tests

```bash
npm test
```

## How analysis works

The MVP favors explainable, deterministic analysis over opaque model output.

At a high level the app:

1. validates a GitHub repository URL
2. attempts a shallow clone when `git` is available
3. falls back to GitHub API/content retrieval when `git` is unavailable in the runtime
4. scans repository files and common manifest/config locations
5. derives stack, architecture, feature, and risk signals from file layout and dependency evidence
6. composes a structured report with technical, commercial, and rebuild recommendation sections
7. stores the report as JSON under local runtime storage
8. caches generated reports in browser storage so recent analyses can still be reopened if runtime-local storage disappears

## Storage and recovery model

Generated reports are persisted locally in a runtime-writable storage directory.

Default location:

```text
<os.tmpdir()>/repo-to-product-intelligence-platform/reports
```

Optional override:

```text
$RUNTIME_STORAGE_DIR/reports
```

In addition to server-side storage, PAP-457 adds browser-side caching for recent reports:

- report payloads are cached in browser storage after analysis
- cached reports are indexed and de-duplicated by report id
- the newest copy wins when server and browser both contain the same report
- history and report detail pages can rebuild state from browser cache when server-local storage is missing

This keeps the history and report views more resilient without adding a database in Phase 1.

## Release readiness notes

Verified in the repository at handoff time:

- Grunt implementation commit exists: `dcbd4b8 feat(pap-457): implement Check once its Not Able to Do Any things Why Its Fall`
- documentation reflects the reported "Report not found" failure and the browser-cache recovery behavior added in PAP-457
- setup guidance includes `npm install` before run/build commands
- the app now documents a two-layer persistence model: runtime storage plus browser cache recovery
- prior PAP-456 clone fallback and PAP-455 runtime storage hardening remain documented for deployment handoff

## Known MVP limits

- analyzes public GitHub repositories only
- fallback behavior depends on GitHub-accessible repository metadata/content rather than a full local clone
- browser-cache recovery only works for reports generated or previously opened in that browser
- clearing browser storage or switching devices/browsers removes the client-side recovery path
- stores reports on local disk plus browser cache rather than a shared database
- commercial analysis is evidence-based but still intended as a first-pass recommendation, not a final investment memo

## Optional deployment handoff note

If deployment runs in an environment without the `git` binary, PAP-456 should still allow analysis of public repositories through the fallback path. If deployment runtime storage is ephemeral or instance-local, PAP-457 should still let the same browser recover recently generated reports through browser cache. If both cloning/storage and browser cache recovery fail, verify the repository URL is public and reachable, then rerun analysis to regenerate the report.
