# repo-to-product-intelligence-platform

Repository Analyzer MVP for PAP-453, with PAP-455 deployment hardening. This app takes a public GitHub repository URL, clones the repo, inspects deterministic repository signals, and produces a structured technical + commercial intelligence report.

## What was built for PAP-453

Phase 1 delivers the analyzer workflow described in the ticket:

- submit a public GitHub repository URL
- clone the repository server-side for analysis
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

## Routes

- `/` — analyzer landing page and repository submission form
- `/history` — previously saved analysis reports
- `/reports/[reportId]` — detailed technical and commercial report
- `/api/analyze` — POST endpoint to run analysis
- `/api/history` — GET endpoint for recent reports
- `/api/reports/[reportId]` — GET endpoint for a saved report
- `/api/health` — health check endpoint

## What was fixed for PAP-455

PAP-455 addressed the runtime failure shown in the ticket:

```text
ENOENT: no such file or directory, mkdir '/var/task/.tmp'
```

The analyzer previously depended on a deployment-host path that is not safe across serverless environments. The implementation now uses runtime-safe temporary storage rooted at the operating system temp directory, with an optional override via `RUNTIME_STORAGE_DIR`.

What this means operationally:

- cloned repositories are stored under an OS temp location instead of `/var/task/.tmp`
- saved reports are written to the same runtime-safe storage root
- deployments such as Vercel/serverless environments can create the needed directories at runtime
- operators can explicitly control the storage root with `RUNTIME_STORAGE_DIR`

This keeps the Phase 1 analyzer flow unchanged for users while making the app work in environments where the app bundle directory is read-only.

## Setup

### Prerequisites

- Node.js 22+ recommended
- npm
- git available on PATH
- outbound network access to clone public GitHub repositories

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
2. clones the public repo with shallow history
3. scans repository files and common manifest/config locations
4. derives stack, architecture, feature, and risk signals from file layout and dependency evidence
5. composes a structured report with technical, commercial, and rebuild recommendation sections
6. stores the report as JSON under `.data/reports`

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

- `npm test` passes
- `npm run build` passes
- app routes are present for landing, history, report detail, and API access
- PAP-455 runtime storage behavior no longer relies on `/var/task/.tmp`
- runtime storage can be redirected with `RUNTIME_STORAGE_DIR` when deployments need a custom writable path

## Known MVP limits

- analyzes public GitHub repositories only
- relies on deterministic heuristics rather than deep semantic code understanding
- stores reports on local disk rather than a shared database
- commercial analysis is evidence-based but still intended as a first-pass recommendation, not a final investment memo

## Future-friendly extension points

The current implementation leaves room for later roadmap phases mentioned in the ticket:

- deeper repository intelligence using parsers/embeddings
- PRD and implementation-plan generation
- continuous repository tracking
- automated MVP recreation and deployment
- Vercel deployment integration for generated outputs
