# PAP-457 · Architect Plan

## Ticket
Investigate why the deployed analyzer "falls" when analyzing a repo URL and produce a concrete fix plan only.

## What I verified
- **Tests pass locally**: `npm test` → 6/6 passing
- **Build passes locally**: `npm run build` succeeds
- **Real repo analysis works on a single local instance**:
  - `POST /api/analyze` with `https://github.com/AkashKyma/github-repo-to-product-intelligence-platform` returns `200`
  - follow-up `GET /api/reports/<reportId>` returns `200`

## Root cause diagnosis
This does **not** look like the primary failure is GitHub fetching anymore.

The analyzer already has a GitHub fallback path in `src/lib/analysis/orchestrator.ts`, and the local end-to-end run proved the repo URL can be analyzed successfully.

The stronger failure is **report persistence across requests in deployment**:
- `src/lib/persistence/reports.ts` saves JSON reports to disk
- the disk path comes from `src/lib/runtime/storage.ts`
- default storage is `os.tmpdir()/repo-to-product-intelligence-platform`
- on Vercel/serverless-style deployment, that storage is **instance-local and ephemeral**
- `/api/analyze` may save the report on one instance, but `/reports/[reportId]` or `/api/reports/[reportId]` may execute on another instance and not find the file
- that matches the user-facing symptom shown in the screenshot: **"404 Report not found"** after analysis

So the user-visible failure is most likely:
1. analysis completes,
2. redirect happens,
3. the next request cannot read the saved report from shared storage,
4. the app renders `app/not-found.tsx`.

## Current stack
- **Framework**: Next.js 15 App Router
- **UI**: React 19
- **Validation**: Zod
- **Tests**: Vitest
- **Analysis engine**: server-side deterministic repo scan + GitHub fallback
- **Persistence today**: local JSON files in temp storage

## In-scope pages
- `/` — analyzer landing page
- `/history` — recent reports
- `/reports/[reportId]` — report detail page

## In-scope components
- `components/RepoUrlForm.tsx` — submit/redirect flow
- `components/PageShell.tsx` — layout shell only
- `components/ReportSectionCard.tsx`, `InsightsList.tsx`, `SummaryMetric.tsx`, `SectionNav.tsx` — presentation-only, low-risk

## In-scope APIs
- `POST /api/analyze` — already returns full report payload plus `reportId`
- `GET /api/reports/[reportId]` — currently depends on temp-file lookup
- `GET /api/history` — currently depends on temp-file listing

## Concrete implementation plan for Grunt

### 1) Stop relying on server temp storage as the only source of truth
Refactor persistence into a small abstraction so the UI can work even when server-side local files are missing.

Target files:
- `src/lib/persistence/reports.ts`
- optionally new helper: `src/lib/persistence/report-cache.ts`

Plan:
- keep the existing file-backed functions for local dev/test
- add a browser-session fallback path for freshly generated reports
- do **not** remove existing server persistence yet; treat it as best-effort

### 2) Use the API response payload for immediate report rendering
`POST /api/analyze` already returns the full `report`, which is enough to render the next page without re-fetching from temp disk.

Target file:
- `components/RepoUrlForm.tsx`

Plan:
- after a successful analyze response, store the returned report in `sessionStorage` (or `localStorage`) keyed by `reportId`
- then redirect to `/reports/[reportId]`
- update status copy from **"Cloning the repository..."** to broader wording like **"Fetching and analyzing the repository..."**

Why:
- this removes the immediate dependency on shared server filesystem state during the redirect
- it preserves the current API contract with minimal surface-area change

### 3) Make the report detail route resilient when server storage misses
The current route page is a server component that calls `getReport(reportId)` and immediately `notFound()`s.
That is too strict for serverless deployment.

Target files:
- `app/reports/[reportId]/page.tsx`
- likely new client component, e.g. `components/ReportPageClient.tsx`

Plan:
- convert the report page into a wrapper that can hydrate from browser-stored report data first
- client flow:
  1. check `sessionStorage/localStorage` for `reportId`
  2. if found, render the report immediately
  3. in background, optionally call `/api/reports/[reportId]` to revalidate
  4. if server returns 404 but cached report exists, keep rendering cached report instead of sending user to global 404
- only show the "Report not found" state when **both** browser cache and API lookup fail

Why:
- fixes the exact redirect-to-404 failure path
- keeps page usable in deployed environments without introducing infra during this ticket

### 4) Make history page degrade gracefully the same way
`/history` currently reads only server-side file storage, which will be empty/inconsistent across instances.

Target file:
- `app/history/page.tsx`
- optionally a new client helper/component for merged history

Plan:
- merge two sources for history display:
  - best-effort server reports from `/api/history`
  - browser-stored recent reports from local/session storage
- de-duplicate by `reportId`
- show cached recent analyses even if temp-file storage is empty in deployment

Why:
- keeps the MVP usable after analysis
- avoids the "it worked, then disappeared" experience on hosted environments

### 5) Keep the existing analyzer core unchanged unless a bug is found
Target files:
- `src/lib/analysis/orchestrator.ts`
- `src/lib/analysis/github.ts`

Plan:
- do not rewrite fetch/clone logic in this ticket unless Grunt finds a reproducible repo-fetch failure
- local proof already shows the reference repo URL analyzes successfully on this branch
- the higher-value fix is in persistence/render handoff, not the analyzer itself

## Testing plan for Pedant

### Automated
Add/update tests for:
1. `components/RepoUrlForm` submit success behavior
   - stores `report` payload in browser storage
   - redirects using returned `reportId`
2. report page loader behavior
   - renders from browser cache when API lookup fails with 404
   - renders not-found state only when both cache and API miss
3. history behavior
   - merges cached reports with API results
   - de-duplicates entries by `reportId`
4. existing analyzer tests remain green

### Manual
1. Run locally and analyze:
   - `https://github.com/AkashKyma/github-repo-to-product-intelligence-platform`
2. Confirm redirect lands on rendered report
3. Refresh the report page and verify behavior is still sane
4. Open `/history` and confirm recent report appears
5. In a deployment-like environment, confirm the app no longer drops straight into global 404 after analysis

## Risks / notes
- Browser storage fallback fixes the hosted UX quickly, but it is **session/browser scoped**, not true multi-user durable persistence
- If long-term shared history is required, a follow-up should add a real durable store (DB/KV/blob) behind the same persistence abstraction
- Keep this ticket focused on restoring the report flow; do not expand into auth/database product work unless explicitly requested

## Handoff summary
- **Most likely bug**: temp-file persistence is not shared across deployed requests, causing report lookup 404s after successful analysis
- **Best next implementation**: browser-cached handoff for report detail/history, while keeping file persistence as best-effort local support
- **No code implementation done in this phase**

ARCHITECT_DONE: plan ready for Grunt.
