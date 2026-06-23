export type Confidence = 'low' | 'medium' | 'high';
export type RiskLevel = 'low' | 'medium' | 'high';
export type ComplexityLevel = 'low' | 'moderate' | 'high';

export interface RepositoryInput {
  repoUrl: string;
}

export interface RepositoryMetadata {
  url: string;
  owner: string;
  name: string;
  cloneUrl: string;
  displayName: string;
  analyzedAt: string;
}

export interface FileSignal {
  path: string;
  reason: string;
}

export interface LanguageSignal {
  name: string;
  files: number;
}

export interface DetectedTechStack {
  languages: LanguageSignal[];
  frameworks: string[];
  runtimes: string[];
  packageManagers: string[];
  testing: string[];
  deployment: string[];
  data: string[];
  infra: string[];
}

export interface ArchitectureAnalysis {
  shape: string;
  confidence: Confidence;
  summary: string;
  evidence: string[];
}

export interface FeatureInference {
  name: string;
  description: string;
  confidence: Confidence;
  evidence: string[];
}

export interface DependencyInsight {
  name: string;
  kind: 'dependency' | 'operational';
  riskLevel: RiskLevel;
  summary: string;
}

export interface ComplexityAssessment {
  level: ComplexityLevel;
  score: number;
  summary: string;
  drivers: string[];
}

export interface CommercialAssessment {
  marketCategory: string;
  targetUsers: string[];
  monetizationIdeas: string[];
  moatSignals: string[];
  maintenanceComplexity: string;
  effortEstimate: string;
  score: number;
  summary: string;
  competitorAngles: string[];
}

export interface RebuildRecommendation {
  mvpScope: string[];
  recommendedStack: string[];
  milestones: string[];
  risks: string[];
}

export interface ManualReviewNote {
  title: string;
  detail: string;
}

export interface RawSignals {
  fileCount: number;
  directories: string[];
  manifestFiles: string[];
  signalFiles: FileSignal[];
  readmeExcerpt: string;
}

export interface TechnicalReport {
  summary: string;
  stack: DetectedTechStack;
  architecture: ArchitectureAnalysis;
  features: FeatureInference[];
  dependencyInsights: DependencyInsight[];
  complexity: ComplexityAssessment;
}

export interface AnalysisReport {
  reportId: string;
  repo: RepositoryMetadata;
  repoSummary: string;
  technical: TechnicalReport;
  commercial: CommercialAssessment;
  recommendations: RebuildRecommendation;
  manualReview: ManualReviewNote[];
  rawSignals: RawSignals;
}
