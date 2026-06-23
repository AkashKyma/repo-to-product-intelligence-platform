# repo-to-product-intelligence-platform

Repository Analyzer MVP for PAP-453, with PAP-455 deployment hardening and PAP-456 clone-failure recovery. This app takes a public GitHub repository URL, analyzes deterministic repository signals, and produces a structured technical + commercial intelligence report that stays usable even when `git` is unavailable in the runtime.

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

## What was built for PAP-453

Phase 1 delivers the analyzer workflow described in the ticket:

- submit a public GitHub repository URL
- analyze the repository server-side
- detect stack signals such as languages, frameworks, testing tools, deployment surfaces, and manifests
- infer architecture shape, product features, dependency/operational risks, and complexity
- generate a commercial assessment with market category, buyers, monetization ideas, moat signals, and effort estimate
- save reports locally for later review
- browse prior runs in a report history view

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

## Implemented user flow

1. Open the home page
2. Paste a GitHub repository URL
3. Submit for analysis
4. Review the generated report page
5. Revisit prior analyses from `/history`

## Routes

- `/` — analyzer landing page and repository submission form
- `/history` — previously saved analysis reports
- `/reports/[reportId]` — detailed technical and commercial report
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
npm run dev
```

Then open `http://localhost:3000`.

### Production build

```bash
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

## Storage

Generated reports are persisted locally in a runtime-writable storage directory.

Default location:

```text
<os.tmpdir()>/repo-to-product-intelligence-platform/reports
```

Optional override:

```text
$RUNTIME_STORAGE_DIR/reports
```

This keeps the history page working without adding a database in Phase 1, while remaining compatible with serverless deployments.

## Release readiness notes

Verified in the repository at handoff time:

- Grunt implementation commit exists: `910e555 feat(pap-456): add GitHub API fallback for repository analysis`
- documentation now reflects fallback behavior for `spawn git ENOENT`
- setup guidance now treats `git` as optional for environments that rely on fallback analysis
- app routes are present for landing, history, report detail, and API access
- prior PAP-455 runtime storage hardening remains documented for serverless compatibility

## Known MVP limits

- analyzes public GitHub repositories only
- fallback behavior depends on GitHub-accessible repository metadata/content rather than a full local clone
- relies on deterministic heuristics rather than deep semantic code understanding
- stores reports on local disk rather than a shared database
- commercial analysis is evidence-based but still intended as a first-pass recommendation, not a final investment memo

## Optional deployment handoff note

If deployment runs in an environment without the `git` binary, PAP-456 should still allow analysis of public repositories through the fallback path. If both cloning and GitHub content access fail, verify the repository URL is public and reachable from the deployment environment.
