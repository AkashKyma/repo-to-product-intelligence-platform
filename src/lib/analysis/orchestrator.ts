import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { buildRepositoryMetadata, parseGitHubRepositoryUrl } from '@/src/lib/analysis/github';
import { getWritableAppPath } from '@/src/lib/runtime/storage';
import type {
  AnalysisReport,
  ArchitectureAnalysis,
  CommercialAssessment,
  ComplexityAssessment,
  DependencyInsight,
  DetectedTechStack,
  FeatureInference,
  RawSignals,
  RebuildRecommendation,
  RepositoryMetadata,
} from '@/src/types/report';

const execFileAsync = promisify(execFile);
const MAX_FILES = Number(process.env.ANALYSIS_MAX_FILES ?? 350);
const ROOT = process.cwd();
const TMP_ROOT = getWritableAppPath('repos');
const LANGUAGE_MAP: Record<string, string> = {
  '.ts': 'TypeScript',
  '.tsx': 'TypeScript',
  '.js': 'JavaScript',
  '.jsx': 'JavaScript',
  '.py': 'Python',
  '.rb': 'Ruby',
  '.go': 'Go',
  '.rs': 'Rust',
  '.java': 'Java',
  '.kt': 'Kotlin',
  '.swift': 'Swift',
  '.php': 'PHP',
  '.cs': 'C#',
  '.scala': 'Scala',
  '.sh': 'Shell',
  '.md': 'Markdown',
  '.yml': 'YAML',
  '.yaml': 'YAML',
  '.json': 'JSON',
  '.sql': 'SQL',
};
const TEXT_EXTENSIONS = new Set(Object.keys(LANGUAGE_MAP).concat(['.env', '.toml', '.ini', '.txt']));
const IGNORED_DIRS = new Set(['.git', 'node_modules', '.next', 'dist', 'build', 'coverage', 'vendor', 'target', '.turbo']);
const GITHUB_API_BASE_URL = 'https://api.github.com';
const GITHUB_RAW_BASE_URL = 'https://raw.githubusercontent.com';

interface ScannedFile {
  path: string;
  extension: string;
  preview: string;
}

interface PackageSignal {
  dependencies: string[];
  devDependencies: string[];
  packageManager?: string;
  hasBin: boolean;
}

interface RepoScan {
  files: ScannedFile[];
  directories: string[];
  manifestFiles: string[];
  packageSignal: PackageSignal;
  readmeExcerpt: string;
  topLevelDirectories: string[];
}

interface GitHubRepositoryApiResponse {
  default_branch?: string;
}

interface GitHubTreeApiResponse {
  truncated?: boolean;
  tree?: Array<{
    path: string;
    type: 'blob' | 'tree';
  }>;
}

export async function analyzeRepository(repoUrl: string): Promise<AnalysisReport> {
  const repo = buildRepositoryMetadata(repoUrl);
  const reportId = createReportId(repo.displayName);
  const cloneDir = path.join(TMP_ROOT, reportId);
  let usedLocalClone = false;

  try {
    let scan: RepoScan;

    try {
      await clonePublicRepository(repo.cloneUrl, cloneDir);
      usedLocalClone = true;
      scan = await scanRepository(cloneDir);
    } catch (error) {
      if (!isMissingGitBinaryError(error)) {
        throw error;
      }

      scan = await scanRepositoryFromGitHub(repo);
    }

    const stack = detectStack(scan);
    const architecture = inferArchitecture(scan, stack);
    const features = inferFeatures(scan);
    const dependencyInsights = buildDependencyInsights(scan, stack);
    const complexity = buildComplexity(scan, stack, features);
    const commercial = buildCommercialAssessment(repo.displayName, scan, stack, features, complexity);
    const recommendations = buildRecommendations(stack, architecture, complexity, commercial);

    const report: AnalysisReport = {
      reportId,
      repo,
      repoSummary: summarizeRepository(repo.displayName, stack, architecture, features),
      technical: {
        summary: summarizeTechnical(stack, architecture, complexity),
        stack,
        architecture,
        features,
        dependencyInsights,
        complexity,
      },
      commercial,
      recommendations,
      manualReview: [
        {
          title: 'Manual product review still recommended',
          detail:
            'This MVP uses deterministic repository signals. Use it as a strong first-pass analysis, then manually validate user needs, competitive positioning, and hidden operational complexity.',
        },
        {
          title: 'Acceptance criteria were underspecified in the ticket',
          detail:
            'The source ticket did not provide browser-level acceptance criteria, so the report emphasizes explainable technical and commercial evidence for a human to verify.',
        },
      ],
      rawSignals: buildRawSignals(scan),
    };

    return report;
  } finally {
    if (usedLocalClone && String(process.env.KEEP_CLONES).toLowerCase() !== 'true') {
      await fs.rm(cloneDir, { recursive: true, force: true });
    }
  }
}

function createReportId(displayName: string) {
  const slug = displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  return `${slug}-${randomUUID().slice(0, 8)}`;
}

async function clonePublicRepository(cloneUrl: string, cloneDir: string) {
  await fs.mkdir(TMP_ROOT, { recursive: true });
  await fs.rm(cloneDir, { recursive: true, force: true });

  try {
    await execFileAsync('git', ['clone', '--depth', '1', cloneUrl, cloneDir], {
      cwd: ROOT,
      timeout: 90000,
      maxBuffer: 1024 * 1024 * 8,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown git clone failure';
    throw new Error(`Unable to clone repository. Confirm the repo is public and reachable. ${message}`);
  }
}

function isMissingGitBinaryError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /spawn\s+git\s+enoent/i.test(message);
}

async function scanRepositoryFromGitHub(repo: RepositoryMetadata): Promise<RepoScan> {
  const defaultBranch = await fetchDefaultBranch(repo.owner, repo.name);
  const tree = await fetchRepositoryTree(repo.owner, repo.name, defaultBranch);
  const files: ScannedFile[] = [];
  const directories = new Set<string>();
  const manifestFiles = new Set<string>();
  const topLevelDirectories = new Set<string>();

  for (const entry of tree) {
    if (entry.type === 'tree') {
      if (!isIgnoredPath(entry.path)) {
        directories.add(entry.path);
        const topLevelDirectory = entry.path.split('/')[0];
        if (topLevelDirectory) {
          topLevelDirectories.add(topLevelDirectory);
        }
      }
      continue;
    }

    if (files.length >= MAX_FILES || isIgnoredPath(entry.path)) {
      continue;
    }

    addDirectorySignals(entry.path, directories, topLevelDirectories);

    files.push({
      path: entry.path,
      extension: path.extname(entry.path).toLowerCase(),
      preview: '',
    });

    const fileName = path.basename(entry.path);
    if (isManifestFile(fileName)) {
      manifestFiles.add(entry.path);
    }
  }

  const packageSignal = manifestFiles.has('package.json')
    ? await fetchPackageSignal(repo.owner, repo.name, defaultBranch, 'package.json')
    : { dependencies: [], devDependencies: [], hasBin: false };

  const readmePath = files.find((file) => /^readme/i.test(path.basename(file.path)))?.path;
  const readmeExcerpt = readmePath
    ? await fetchGitHubTextFile(repo.owner, repo.name, defaultBranch, readmePath, 4000)
    : '';

  return {
    files,
    directories: Array.from(directories).sort(),
    manifestFiles: Array.from(manifestFiles).sort(),
    packageSignal,
    readmeExcerpt,
    topLevelDirectories: Array.from(topLevelDirectories).sort(),
  };
}

function isIgnoredPath(relativePath: string) {
  return relativePath.split('/').some((segment) => IGNORED_DIRS.has(segment));
}

function addDirectorySignals(
  relativePath: string,
  directories: Set<string>,
  topLevelDirectories: Set<string>,
) {
  const parentDirectory = path.posix.dirname(relativePath);

  if (parentDirectory === '.') {
    return;
  }

  const segments = parentDirectory.split('/');
  for (let index = 0; index < segments.length; index += 1) {
    const directoryPath = segments.slice(0, index + 1).join('/');
    directories.add(directoryPath);
  }

  const topLevelDirectory = segments[0];
  if (topLevelDirectory) {
    topLevelDirectories.add(topLevelDirectory);
  }
}

function getGitHubHeaders() {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'repo-to-product-intelligence-platform',
  };
  const token = process.env.GITHUB_TOKEN?.trim();

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return headers;
}

async function fetchDefaultBranch(owner: string, name: string) {
  const response = await fetch(`${GITHUB_API_BASE_URL}/repos/${owner}/${name}`, {
    headers: getGitHubHeaders(),
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(`Unable to inspect repository metadata from GitHub API (${response.status}).`);
  }

  const payload = await response.json() as GitHubRepositoryApiResponse;
  if (!payload.default_branch) {
    throw new Error('GitHub API response did not include a default branch.');
  }

  return payload.default_branch;
}

async function fetchRepositoryTree(owner: string, name: string, defaultBranch: string) {
  const response = await fetch(
    `${GITHUB_API_BASE_URL}/repos/${owner}/${name}/git/trees/${encodeURIComponent(defaultBranch)}?recursive=1`,
    {
      headers: getGitHubHeaders(),
      cache: 'no-store',
    },
  );

  if (!response.ok) {
    throw new Error(`Unable to inspect repository contents from GitHub API (${response.status}).`);
  }

  const payload = await response.json() as GitHubTreeApiResponse;
  if (!Array.isArray(payload.tree)) {
    throw new Error('GitHub API response did not include a repository tree.');
  }

  return payload.tree.sort((left, right) => left.path.localeCompare(right.path));
}

async function fetchPackageSignal(owner: string, name: string, defaultBranch: string, filePath: string): Promise<PackageSignal> {
  try {
    const raw = await fetchGitHubTextFile(owner, name, defaultBranch, filePath);
    return readPackageSignalFromText(raw);
  } catch {
    return {
      dependencies: [],
      devDependencies: [],
      hasBin: false,
    };
  }
}

async function fetchGitHubTextFile(owner: string, name: string, defaultBranch: string, filePath: string, maxLength?: number) {
  const encodedPath = filePath.split('/').map((segment) => encodeURIComponent(segment)).join('/');
  const response = await fetch(`${GITHUB_RAW_BASE_URL}/${owner}/${name}/${encodeURIComponent(defaultBranch)}/${encodedPath}`, {
    headers: {
      'User-Agent': 'repo-to-product-intelligence-platform',
    },
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(`Unable to read ${filePath} from GitHub (${response.status}).`);
  }

  const content = await response.text();
  return typeof maxLength === 'number' ? content.slice(0, maxLength) : content;
}

async function scanRepository(repoDir: string): Promise<RepoScan> {
  const files: ScannedFile[] = [];
  const directories = new Set<string>();
  const manifestFiles = new Set<string>();
  const topLevelDirectories = new Set<string>();
  const packageSignal: PackageSignal = {
    dependencies: [],
    devDependencies: [],
    hasBin: false,
  };

  await walk(repoDir, repoDir, files, directories, manifestFiles, topLevelDirectories, packageSignal);

  const readme = files.find((file) => /^readme/i.test(path.basename(file.path)));

  return {
    files,
    directories: Array.from(directories).sort(),
    manifestFiles: Array.from(manifestFiles).sort(),
    packageSignal,
    readmeExcerpt: readme?.preview ?? '',
    topLevelDirectories: Array.from(topLevelDirectories).sort(),
  };
}

async function walk(
  currentDir: string,
  repoDir: string,
  files: ScannedFile[],
  directories: Set<string>,
  manifestFiles: Set<string>,
  topLevelDirectories: Set<string>,
  packageSignal: PackageSignal,
): Promise<void> {
  if (files.length >= MAX_FILES) {
    return;
  }

  const entries = await fs.readdir(currentDir, { withFileTypes: true });

  for (const entry of entries) {
    if (files.length >= MAX_FILES) {
      break;
    }

    const absolutePath = path.join(currentDir, entry.name);
    const relativePath = path.relative(repoDir, absolutePath).replace(/\\/g, '/');

    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) {
        continue;
      }

      directories.add(relativePath);
      const top = relativePath.split('/')[0];
      if (top) {
        topLevelDirectories.add(top);
      }
      await walk(absolutePath, repoDir, files, directories, manifestFiles, topLevelDirectories, packageSignal);
      continue;
    }

    const extension = path.extname(entry.name).toLowerCase();
    const preview = TEXT_EXTENSIONS.has(extension) || /^readme/i.test(entry.name)
      ? await readPreview(absolutePath)
      : '';

    files.push({ path: relativePath, extension, preview });

    if (isManifestFile(entry.name)) {
      manifestFiles.add(relativePath);
    }

    if (relativePath === 'package.json') {
      Object.assign(packageSignal, await readPackageSignal(absolutePath));
    }
  }
}

async function readPreview(filePath: string) {
  try {
    const content = await fs.readFile(filePath, 'utf8');
    return content.slice(0, 4000);
  } catch {
    return '';
  }
}

async function readPackageSignal(filePath: string): Promise<PackageSignal> {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return readPackageSignalFromText(raw);
  } catch {
    return {
      dependencies: [],
      devDependencies: [],
      hasBin: false,
    };
  }
}

function readPackageSignalFromText(raw: string): PackageSignal {
  const parsed = JSON.parse(raw) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    packageManager?: string;
    bin?: string | Record<string, string>;
  };

  return {
    dependencies: Object.keys(parsed.dependencies ?? {}),
    devDependencies: Object.keys(parsed.devDependencies ?? {}),
    packageManager: parsed.packageManager,
    hasBin: Boolean(parsed.bin),
  };
}

function isManifestFile(fileName: string) {
  return [
    'package.json',
    'pnpm-lock.yaml',
    'package-lock.json',
    'yarn.lock',
    'requirements.txt',
    'pyproject.toml',
    'go.mod',
    'Cargo.toml',
    'Gemfile',
    'docker-compose.yml',
    'Dockerfile',
    'vercel.json',
    'terraform.tf',
  ].includes(fileName);
}

function detectStack(scan: RepoScan): DetectedTechStack {
  const languageCounts = new Map<string, number>();
  const frameworks = new Set<string>();
  const runtimes = new Set<string>();
  const packageManagers = new Set<string>();
  const testing = new Set<string>();
  const deployment = new Set<string>();
  const data = new Set<string>();
  const infra = new Set<string>();

  for (const file of scan.files) {
    const language = LANGUAGE_MAP[file.extension];
    if (language) {
      languageCounts.set(language, (languageCounts.get(language) ?? 0) + 1);
    }

    if (file.path === 'Dockerfile' || file.path.startsWith('.github/workflows/')) {
      infra.add(file.path === 'Dockerfile' ? 'Docker' : 'GitHub Actions');
    }

    if (file.path === 'vercel.json') {
      deployment.add('Vercel');
    }
    if (/terraform|k8s|kubernetes/i.test(file.path)) {
      infra.add('Infrastructure as Code');
    }
  }

  const dependencyNames = [...scan.packageSignal.dependencies, ...scan.packageSignal.devDependencies];
  const dependencySet = new Set(dependencyNames.map((name) => name.toLowerCase()));

  if (scan.manifestFiles.some((file) => file === 'package.json')) runtimes.add('Node.js');
  if (scan.manifestFiles.some((file) => file === 'requirements.txt' || file === 'pyproject.toml')) runtimes.add('Python');
  if (scan.manifestFiles.some((file) => file === 'go.mod')) runtimes.add('Go');
  if (scan.manifestFiles.some((file) => file === 'Cargo.toml')) runtimes.add('Rust');
  if (scan.manifestFiles.some((file) => file === 'Gemfile')) runtimes.add('Ruby');

  if (scan.manifestFiles.includes('package-lock.json')) packageManagers.add('npm');
  if (scan.manifestFiles.includes('pnpm-lock.yaml')) packageManagers.add('pnpm');
  if (scan.manifestFiles.includes('yarn.lock')) packageManagers.add('yarn');
  if (scan.packageSignal.packageManager) packageManagers.add(scan.packageSignal.packageManager.split('@')[0]);

  const frameworkRules: Array<[string, string]> = [
    ['next', 'Next.js'],
    ['react', 'React'],
    ['vue', 'Vue'],
    ['nuxt', 'Nuxt'],
    ['svelte', 'Svelte'],
    ['express', 'Express'],
    ['fastify', 'Fastify'],
    ['nestjs', 'NestJS'],
    ['django', 'Django'],
    ['flask', 'Flask'],
    ['rails', 'Ruby on Rails'],
    ['electron', 'Electron'],
  ];

  const testingRules: Array<[string, string]> = [
    ['vitest', 'Vitest'],
    ['jest', 'Jest'],
    ['playwright', 'Playwright'],
    ['cypress', 'Cypress'],
    ['testing-library', 'Testing Library'],
  ];

  const dataRules: Array<[string, string]> = [
    ['prisma', 'Prisma'],
    ['drizzle', 'Drizzle'],
    ['mongoose', 'MongoDB / Mongoose'],
    ['pg', 'Postgres'],
    ['mysql', 'MySQL'],
    ['sqlite', 'SQLite'],
    ['redis', 'Redis'],
  ];

  for (const [needle, label] of frameworkRules) {
    if (dependencySet.has(needle)) frameworks.add(label);
  }

  for (const [needle, label] of testingRules) {
    if ([...dependencySet].some((dep) => dep.includes(needle))) testing.add(label);
  }

  for (const [needle, label] of dataRules) {
    if ([...dependencySet].some((dep) => dep.includes(needle))) data.add(label);
  }

  if (scan.packageSignal.hasBin) frameworks.add('CLI packaging');
  if (scan.files.some((file) => file.path.startsWith('app/') || file.path.startsWith('pages/'))) {
    frameworks.add('File-based web routing');
  }
  if (scan.files.some((file) => file.path === 'Dockerfile')) {
    deployment.add('Containerized deployment');
  }

  return {
    languages: Array.from(languageCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, files]) => ({ name, files })),
    frameworks: Array.from(frameworks).sort(),
    runtimes: Array.from(runtimes).sort(),
    packageManagers: Array.from(packageManagers).sort(),
    testing: Array.from(testing).sort(),
    deployment: Array.from(deployment).sort(),
    data: Array.from(data).sort(),
    infra: Array.from(infra).sort(),
  };
}

function inferArchitecture(scan: RepoScan, stack: DetectedTechStack): ArchitectureAnalysis {
  const evidence: string[] = [];
  let shape = 'General software project';
  let confidence: ArchitectureAnalysis['confidence'] = 'medium';

  const dependencySet = new Set([...scan.packageSignal.dependencies, ...scan.packageSignal.devDependencies].map((item) => item.toLowerCase()));

  if (scan.manifestFiles.includes('pnpm-workspace.yaml') || scan.files.some((file) => file.path.startsWith('packages/'))) {
    shape = 'Monorepo workspace';
    confidence = 'high';
    evidence.push('Workspace files or packages/ directory detected.');
  } else if (dependencySet.has('next') || scan.files.some((file) => file.path.startsWith('app/') || file.path.startsWith('pages/'))) {
    shape = 'Server-rendered web application';
    confidence = 'high';
    evidence.push('Next.js or web routing conventions detected.');
  } else if (dependencySet.has('express') || dependencySet.has('fastify') || scan.files.some((file) => /route|controller|api/i.test(file.path))) {
    shape = 'API/service backend';
    confidence = 'medium';
    evidence.push('Server framework dependencies or API folders detected.');
  } else if (scan.packageSignal.hasBin || dependencySet.has('commander') || dependencySet.has('yargs')) {
    shape = 'CLI application';
    confidence = 'medium';
    evidence.push('Executable packaging or CLI libraries detected.');
  } else if (scan.files.some((file) => file.path.startsWith('src/') && /index\.(ts|js|py|go|rs)$/i.test(file.path))) {
    shape = 'Reusable library or service module';
    confidence = 'medium';
    evidence.push('Source-first package layout detected.');
  } else {
    evidence.push('No strong framework signature found; analysis inferred from file layout.');
  }

  const summary = `${shape} with ${stack.languages[0]?.name ?? 'mixed'} as the dominant language and ${stack.frameworks.slice(0, 2).join(', ') || 'light framework coupling'} in the core stack.`;

  return { shape, confidence, summary, evidence };
}

function inferFeatures(scan: RepoScan): FeatureInference[] {
  const features: FeatureInference[] = [];
  const directoryNames = new Set(scan.topLevelDirectories.map((item) => item.toLowerCase()));
  const readme = scan.readmeExcerpt.toLowerCase();

  const rules: Array<[string, FeatureInference]> = [
    ['auth', { name: 'Authentication or access control', description: 'The repository likely contains sign-in, authorization, or account security flows.', confidence: 'medium', evidence: ['Directory or file names mention auth-related modules.'] }],
    ['api', { name: 'Public or internal API surface', description: 'The codebase exposes service endpoints or integration routes.', confidence: 'medium', evidence: ['API-oriented folders or route files were detected.'] }],
    ['dashboard', { name: 'Dashboard experience', description: 'The product likely includes an operational dashboard or internal control surface.', confidence: 'medium', evidence: ['Dashboard-related directories were found.'] }],
    ['admin', { name: 'Administrative workflows', description: 'There are signs of admin-oriented capabilities for moderation, configuration, or reporting.', confidence: 'medium', evidence: ['Admin-related directories were found.'] }],
    ['components', { name: 'Reusable UI system', description: 'The project appears to invest in reusable interface primitives or shared presentation layers.', confidence: 'medium', evidence: ['Shared component structure detected.'] }],
    ['docs', { name: 'Documentation or knowledge delivery', description: 'Documentation appears to be part of the repository footprint or product experience.', confidence: 'low', evidence: ['Docs folder or README emphasis detected.'] }],
    ['payments', { name: 'Billing or payments workflow', description: 'The product may include checkout, subscriptions, or invoicing capabilities.', confidence: 'low', evidence: ['Payment-related naming detected.'] }],
  ];

  for (const [needle, feature] of rules) {
    if (directoryNames.has(needle) || readme.includes(needle)) {
      features.push(feature);
    }
  }

  if (features.length === 0) {
    for (const directory of scan.topLevelDirectories.slice(0, 4)) {
      features.push({
        name: `${humanize(directory)} module`,
        description: `The ${directory} area looks like a primary module or bounded context in the repository.`,
        confidence: 'low',
        evidence: [`Top-level directory detected: ${directory}`],
      });
    }
  }

  if (features.length === 0) {
    features.push({
      name: 'Core application logic',
      description: 'The repository has a compact footprint, so features appear concentrated in a single core application flow.',
      confidence: 'low',
      evidence: ['Limited top-level segmentation in the scanned file tree.'],
    });
  }

  return features.slice(0, 6);
}

function buildDependencyInsights(scan: RepoScan, stack: DetectedTechStack): DependencyInsight[] {
  const insights: DependencyInsight[] = [];
  const totalDependencies = scan.packageSignal.dependencies.length + scan.packageSignal.devDependencies.length;

  if (totalDependencies > 60) {
    insights.push({
      name: 'Large dependency surface',
      kind: 'dependency',
      riskLevel: 'high',
      summary: `The project declares ${totalDependencies} direct dependencies, which raises upgrade, security, and bundle maintenance risk.`,
    });
  } else if (totalDependencies > 20) {
    insights.push({
      name: 'Moderate dependency footprint',
      kind: 'dependency',
      riskLevel: 'medium',
      summary: `The project declares ${totalDependencies} direct dependencies, suggesting normal but non-trivial ongoing maintenance.`,
    });
  } else {
    insights.push({
      name: 'Lean dependency footprint',
      kind: 'dependency',
      riskLevel: 'low',
      summary: `The project keeps dependencies relatively lean (${totalDependencies} direct packages), which should simplify upgrades and audits.`,
    });
  }

  if (stack.infra.length > 1 || stack.deployment.length > 1) {
    insights.push({
      name: 'Multi-surface deployment complexity',
      kind: 'operational',
      riskLevel: 'medium',
      summary: 'The repository references multiple deployment or infrastructure surfaces, increasing environment coordination effort.',
    });
  }

  if (stack.testing.length === 0) {
    insights.push({
      name: 'Sparse testing signals',
      kind: 'operational',
      riskLevel: 'medium',
      summary: 'No strong automated testing signature was detected, so release confidence may rely heavily on manual verification.',
    });
  }

  return insights;
}

function buildComplexity(scan: RepoScan, stack: DetectedTechStack, features: FeatureInference[]): ComplexityAssessment {
  let score = 20;
  const drivers: string[] = [];

  score += Math.min(scan.files.length / 8, 25);
  score += stack.languages.length * 5;
  score += stack.frameworks.length * 4;
  score += stack.infra.length * 6;
  score += features.length * 3;

  if (scan.files.length > 150) drivers.push('Large scanned file footprint');
  if (stack.languages.length > 2) drivers.push('Multiple implementation languages');
  if (stack.frameworks.length > 2) drivers.push('Several framework concerns detected');
  if (stack.infra.length > 0) drivers.push('Infrastructure automation present');
  if (scan.packageSignal.dependencies.length > 30) drivers.push('High dependency coordination');

  score = Math.min(Math.round(score), 100);

  const level = score >= 70 ? 'high' : score >= 40 ? 'moderate' : 'low';
  const summary =
    level === 'high'
      ? 'The repository looks broad enough to require disciplined decomposition before recreating an MVP.'
      : level === 'moderate'
        ? 'The repository appears manageable for an MVP rebuild, but some subsystem prioritization will be important.'
        : 'The repository appears compact enough for a fast MVP recreation with limited hidden surface area.';

  return {
    level,
    score,
    summary,
    drivers: drivers.length > 0 ? drivers : ['Compact codebase footprint'],
  };
}

function buildCommercialAssessment(
  displayName: string,
  scan: RepoScan,
  stack: DetectedTechStack,
  features: FeatureInference[],
  complexity: ComplexityAssessment,
): CommercialAssessment {
  const descriptor = `${displayName} ${scan.readmeExcerpt}`.toLowerCase();
  const marketCategory = inferMarketCategory(descriptor, stack, features);
  const targetUsers = inferTargetUsers(marketCategory);
  const monetizationIdeas = inferMonetizationIdeas(marketCategory);
  const moatSignals = inferMoatSignals(scan, stack);
  const competitorAngles = inferCompetitorAngles(marketCategory);
  const maintenanceComplexity =
    complexity.level === 'high'
      ? 'High — feature sprawl or multi-environment operations will require disciplined ownership.'
      : complexity.level === 'moderate'
        ? 'Moderate — sustainable with a small product team and strong release hygiene.'
        : 'Low — likely maintainable by a compact founding team.';
  const effortEstimate =
    complexity.level === 'high'
      ? '8-14 weeks for a focused MVP rebuild'
      : complexity.level === 'moderate'
        ? '4-8 weeks for a focused MVP rebuild'
        : '2-4 weeks for a focused MVP rebuild';

  let score = 50;
  if (features.length >= 3) score += 10;
  if (stack.testing.length > 0) score += 5;
  if (moatSignals.length >= 2) score += 10;
  if (complexity.level === 'high') score -= 10;
  if (!scan.readmeExcerpt) score -= 8;
  score = Math.max(25, Math.min(92, score));

  return {
    marketCategory,
    targetUsers,
    monetizationIdeas,
    moatSignals,
    maintenanceComplexity,
    effortEstimate,
    score,
    summary: `Commercially, this looks most viable as a ${marketCategory.toLowerCase()} if the rebuild narrows scope to the clearest user-facing workflows and differentiates on execution quality.`,
    competitorAngles,
  };
}

function inferMarketCategory(descriptor: string, stack: DetectedTechStack, features: FeatureInference[]) {
  if (/analytics|insight|intelligence|dashboard|report/i.test(descriptor)) return 'Analytics or intelligence platform';
  if (/commerce|shop|checkout|payment|billing/i.test(descriptor)) return 'Commerce enablement product';
  if (/dev|developer|cli|sdk|api/i.test(descriptor) || stack.frameworks.includes('CLI packaging')) return 'Developer tooling product';
  if (features.some((feature) => /documentation/i.test(feature.name))) return 'Knowledge or documentation product';
  return 'Workflow SaaS product';
}

function inferTargetUsers(marketCategory: string) {
  switch (marketCategory) {
    case 'Analytics or intelligence platform':
      return ['Product teams', 'Engineering leadership', 'Operators needing decision support'];
    case 'Commerce enablement product':
      return ['Online merchants', 'Growth teams', 'Revenue operations'];
    case 'Developer tooling product':
      return ['Software engineers', 'Platform teams', 'Technical founders'];
    case 'Knowledge or documentation product':
      return ['Internal enablement teams', 'Support organizations', 'Educators'];
    default:
      return ['Operations teams', 'Small businesses', 'Cross-functional product teams'];
  }
}

function inferMonetizationIdeas(marketCategory: string) {
  switch (marketCategory) {
    case 'Analytics or intelligence platform':
      return ['Per-seat SaaS subscription', 'Usage-based analysis credits', 'Enterprise reporting package'];
    case 'Commerce enablement product':
      return ['Tiered subscription', 'Transaction-linked premium features', 'Agency or implementation upsells'];
    case 'Developer tooling product':
      return ['Free developer tier with paid team features', 'Hosted cloud convenience plan', 'Enterprise support and compliance add-ons'];
    case 'Knowledge or documentation product':
      return ['Seat-based subscriptions', 'White-label documentation portals', 'Premium AI-assisted search'];
    default:
      return ['Tiered subscription', 'Professional services onboarding', 'Premium automation features'];
  }
}

function inferMoatSignals(scan: RepoScan, stack: DetectedTechStack) {
  const signals: string[] = [];
  if (stack.testing.length > 0) signals.push('Testing discipline suggests quality-oriented execution.');
  if (stack.infra.length > 0) signals.push('Operational automation may support faster and safer releases.');
  if (scan.readmeExcerpt.length > 200) signals.push('Substantial documentation can shorten onboarding and sales cycles.');
  if (stack.data.length > 0) signals.push('Data-layer integration can increase switching costs once customers are active.');
  return signals.length > 0 ? signals : ['No strong moat signals were obvious from the repository surface alone.'];
}

function inferCompetitorAngles(marketCategory: string) {
  switch (marketCategory) {
    case 'Analytics or intelligence platform':
      return ['Compete on faster setup and clearer executive reporting.', 'Differentiate with ongoing repository change tracking and commercialization guidance.'];
    case 'Commerce enablement product':
      return ['Compete on ease of integration and lower operational overhead.', 'Differentiate with vertical-specific workflows.'];
    case 'Developer tooling product':
      return ['Compete on developer experience, speed, and automation depth.', 'Differentiate with team-level visibility and actionability.'];
    default:
      return ['Compete on workflow focus rather than horizontal breadth.', 'Differentiate with opinionated implementation quality.'];
  }
}

function buildRecommendations(
  stack: DetectedTechStack,
  architecture: ArchitectureAnalysis,
  complexity: ComplexityAssessment,
  commercial: CommercialAssessment,
): RebuildRecommendation {
  const recommendedStack = [
    stack.frameworks[0] ?? 'Next.js',
    stack.languages[0]?.name ?? 'TypeScript',
    stack.data[0] ?? 'File-based or managed database persistence',
    'Vercel or container deployment',
  ];

  return {
    mvpScope: [
      'Preserve the primary user journey and remove low-signal supporting features.',
      'Ship a single measurable success loop before expanding automation or integrations.',
      'Instrument core events so future repo intelligence iterations are evidence-driven.',
    ],
    recommendedStack,
    milestones: [
      'Rebuild the main submission and analysis flow.',
      'Implement the core report or user-facing output surface.',
      'Add persistence, monitoring, and deployment hardening.',
    ],
    risks: [
      `Architecture shape is inferred as ${architecture.shape.toLowerCase()}, so hidden internal services may still exist.`,
      `Complexity is rated ${complexity.level}, which should inform milestone scope and staffing.`,
      `Commercial viability score is ${commercial.score}/100 and should be validated with real user interviews before heavy investment.`,
    ],
  };
}

function buildRawSignals(scan: RepoScan): RawSignals {
  return {
    fileCount: scan.files.length,
    directories: scan.topLevelDirectories,
    manifestFiles: scan.manifestFiles,
    signalFiles: scan.files.slice(0, 12).map((file) => ({ path: file.path, reason: file.preview ? 'Content preview inspected' : 'Filename used as structural signal' })),
    readmeExcerpt: scan.readmeExcerpt.trim().slice(0, 1000),
  };
}

function summarizeRepository(displayName: string, stack: DetectedTechStack, architecture: ArchitectureAnalysis, features: FeatureInference[]) {
  const featureList = features.slice(0, 3).map((feature) => feature.name.toLowerCase()).join(', ');
  return `${displayName} appears to be a ${architecture.shape.toLowerCase()} built primarily with ${stack.languages[0]?.name ?? 'mixed technologies'}. Key visible themes include ${featureList || 'a compact core workflow'}.`;
}

function summarizeTechnical(stack: DetectedTechStack, architecture: ArchitectureAnalysis, complexity: ComplexityAssessment) {
  return `${architecture.summary} Complexity is rated ${complexity.level} (${complexity.score}/100), with main signals coming from ${complexity.drivers.slice(0, 3).join(', ').toLowerCase()}.`;
}

function humanize(value: string) {
  return value
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export function analyzeFixtureRepository(repoUrl: string): AnalysisReport {
  const parsed = parseGitHubRepositoryUrl(repoUrl);
  const repo = buildRepositoryMetadata(repoUrl);
  const reportId = createReportId(parsed.displayName);
  const stack: DetectedTechStack = {
    languages: [
      { name: 'TypeScript', files: 42 },
      { name: 'Markdown', files: 8 },
    ],
    frameworks: ['Next.js', 'React'],
    runtimes: ['Node.js'],
    packageManagers: ['npm'],
    testing: ['Vitest'],
    deployment: ['Vercel'],
    data: ['Postgres'],
    infra: ['GitHub Actions'],
  };
  const architecture: ArchitectureAnalysis = {
    shape: 'Server-rendered web application',
    confidence: 'high',
    summary: 'Server-rendered web application with a TypeScript-heavy stack and modern frontend delivery tooling.',
    evidence: ['Fixture analysis path used for automated tests.'],
  };
  const features: FeatureInference[] = [
    {
      name: 'Repository analysis workflow',
      description: 'Users can submit source repositories and receive structured intelligence.',
      confidence: 'high',
      evidence: ['Fixture behavior encodes the core report-generation loop.'],
    },
    {
      name: 'Commercial scoring',
      description: 'The platform estimates product potential and monetization options.',
      confidence: 'medium',
      evidence: ['Fixture mirrors the platform’s decision-support positioning.'],
    },
  ];
  const complexity: ComplexityAssessment = {
    level: 'moderate',
    score: 54,
    summary: 'The fixture represents a manageable MVP-sized web product.',
    drivers: ['Multiple report sections', 'Frontend plus backend coordination'],
  };
  const commercial = buildCommercialAssessment(parsed.displayName, {
    files: [],
    directories: [],
    manifestFiles: ['package.json'],
    packageSignal: { dependencies: ['next', 'react'], devDependencies: ['vitest'], hasBin: false },
    readmeExcerpt: 'A platform for analyzing repositories and turning them into product intelligence.',
    topLevelDirectories: ['app', 'components', 'src'],
  }, stack, features, complexity);

  return {
    reportId,
    repo,
    repoSummary: summarizeRepository(parsed.displayName, stack, architecture, features),
    technical: {
      summary: summarizeTechnical(stack, architecture, complexity),
      stack,
      architecture,
      features,
      dependencyInsights: [
        {
          name: 'Fixture dependency set',
          kind: 'dependency',
          riskLevel: 'low',
          summary: 'Fixture report uses a minimal dependency story for testing the report UI.',
        },
      ],
      complexity,
    },
    commercial,
    recommendations: buildRecommendations(stack, architecture, complexity, commercial),
    manualReview: [
      {
        title: 'Fixture output',
        detail: 'This report is generated from deterministic fixture data for test coverage.',
      },
    ],
    rawSignals: {
      fileCount: 50,
      directories: ['app', 'components', 'src'],
      manifestFiles: ['package.json'],
      signalFiles: [{ path: 'package.json', reason: 'Fixture manifest used for test assertions' }],
      readmeExcerpt: 'Fixture repository for analyzer tests.',
    },
  };
}
