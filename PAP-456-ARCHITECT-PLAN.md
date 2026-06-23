# PAP-456 · Architect Plan

## Ticket
Fix recurring analyzer failure:

`Unable to clone repository. Confirm the repo is public and reachable. spawn git ENOENT`

## Diagnosis
The current analyzer path hard-depends on a system `git` binary:

- `app/api/analyze/route.ts` calls `analyzeRepository(...)`
- `src/lib/analysis/orchestrator.ts` calls `execFile('git', ['clone', ...])`
- on runtimes without `git` installed, Node throws `spawn git ENOENT`
- the UI surfaces that raw failure string from the API

The earlier PAP-455 fix addressed writable temp storage, but not the separate runtime requirement that `git` must exist on PATH.

## Current Stack / Surface Area
- Framework: Next.js 15 App Router
- UI: React 19 client/server components
- Validation: Zod
- Tests: Vitest
- Runtime persistence: local JSON files under writable temp storage

## User-Facing Surfaces In Scope
### Pages
- `/` analyzer landing page (`app/page.tsx`)
- `/history` stored reports (`app/history/page.tsx`)
- `/reports/[reportId]` report detail (`app/reports/[reportId]/page.tsx`)

### Components
- `components/RepoUrlForm.tsx` — submit flow + error presentation
- `components/ExampleRepoButtons.tsx` — unaffected functionally, but useful for regression validation

### API
- `POST /api/analyze` (`app/api/analyze/route.ts`) — primary failure path

### Core logic
- `src/lib/analysis/orchestrator.ts` — clone/download + scan orchestration
- `src/lib/analysis/github.ts` — GitHub URL parsing; likely needs archive URL metadata helpers
- `src/lib/runtime/storage.ts` — writable temp paths already correct, should be reused
- `src/lib/persistence/reports.ts` — no functional change expected

## Implementation Direction
### Preferred fix
Replace the analyzer's hard dependency on shelling out to `git clone` with a runtime-safe repository acquisition strategy for public GitHub repos.

### Strategy
1. **Introduce acquisition abstraction**
   - create a small internal flow like `materializeRepositorySource(...)`
   - responsibility: obtain repository contents in a temp directory regardless of whether `git` exists

2. **Use GitHub archive download as the primary serverless-safe path**
   - derive archive URL from parsed GitHub repo metadata
   - download public repo archive over HTTPS
   - extract into temp storage
   - normalize extracted top-level folder so existing scanner can read the repo root consistently

3. **Optionally keep `git clone` as a secondary/local-dev path**
   - either:
     - prefer archive download always for public GitHub URLs, or
     - detect `git` availability and fall back to archive download when absent
   - for this MVP, public GitHub-only scope makes archive-first simpler and more deployment-safe

4. **Tighten API error mapping**
   - preserve friendly user copy
   - stop leaking `spawn git ENOENT` to the page
   - return actionable messages for:
     - invalid GitHub URL
     - private/inaccessible repo
     - archive download failure / rate limit / 404
     - extraction failure

5. **Keep report generation/scanning unchanged after acquisition**
   - once files exist in a temp directory, current scan/inference/report logic can remain mostly intact

## File-Level Plan
### 1) `src/lib/analysis/github.ts`
Add metadata helpers for public GitHub archive retrieval, likely including:
- default branch archive URL strategy that does not assume `.git clone`
- owner/name-derived download URLs
- possibly a helper returning both normalized repo URL and archive candidate URLs

Note: avoid changing existing validation behavior beyond what repository acquisition needs.

### 2) `src/lib/analysis/orchestrator.ts`
Refactor repository acquisition:
- isolate current clone logic behind a new helper
- remove direct assumption that `execFile('git', ...)` is the only path
- implement archive download + extraction into temp storage
- ensure cleanup semantics remain the same with `KEEP_CLONES`
- ensure scanner receives the real extracted repository root, not the archive wrapper folder

Potential internal helper split:
- `materializeRepository(...)`
- `downloadRepositoryArchive(...)`
- `extractArchive(...)`
- `resolveExtractedRepoRoot(...)`

### 3) `app/api/analyze/route.ts`
Improve error shaping:
- map low-level acquisition errors to stable user-facing strings
- keep HTTP 400/appropriate status behavior consistent with current API expectations

### 4) `components/RepoUrlForm.tsx`
Possible small copy adjustment only if needed:
- replace overly specific "Cloning the repository..." helper text with broader wording like "Fetching and analyzing the repository..."
- no flow change otherwise

## Testing Plan For Grunt/Pedant
### Unit tests to add/update
1. `__tests__/github.test.ts`
   - if new archive URL helper exists, verify expected GitHub archive URL generation

2. `__tests__/orchestrator.test.ts`
   - add tests for the non-demo acquisition path using mocks/stubs
   - verify behavior when `git` is unavailable does **not** bubble `spawn git ENOENT`
   - verify acquisition failure returns stable friendly messaging

3. Add new tests around extraction/root normalization if implemented in isolated helpers

### Manual validation
- run built-in demo report from `/`
- analyze a real public repo (e.g. `https://github.com/openclaw/openclaw`)
- confirm `/reports/[reportId]` renders normally
- confirm `/history` persists the generated report
- verify failure copy for an invalid/private repo is clean and does not mention ENOENT

## Acceptance Criteria
- analyzing a public GitHub repo works even when `git` is not installed in the runtime
- the page no longer shows `spawn git ENOENT`
- report persistence/history still works
- existing fixture/demo path still works
- tests cover the new acquisition path and error mapping

## Risks / Notes
- archive download path may require handling GitHub branch/archive naming differences; implementation should avoid assuming a fixed branch name if possible
- if Node runtime lacks built-in archive extraction support for chosen format, Grunt may need a small dependency or a pure-Node extraction approach
- keep dependencies minimal; this app is otherwise lean
- do not expand scope into database or auth work

## Suggested Handoff Order
1. Grunt: implement acquisition refactor + tests
2. Pedant: run tests/build and verify UI/API behavior
3. Scribe: summarize final fix and own any branch/PR work

ARCHITECT_DONE: plan ready for Grunt.
