export interface User {
  id: string;
  fullName: string;
  email: string;
  currentRole: string | null;
  targetRole: string | null;
  targetJobProfileId: string | null;
  experienceYears: number | null;
  preferredDifficulty: StartingDifficultyLevel;
  primaryResumeId: string | null;
  focusImprovementAreas: string[];
  transferableSkills: string[];
  skillGapSummary: string | null;
  profileCompleted: boolean;
  createdAt: string;
}

export interface SkillGapRecommendation {
  topic: string;
  reason: string;
  priority: 'high' | 'medium';
}

export interface SkillGapAnalysis {
  transferableSkills: string[];
  recommendedImprovements: SkillGapRecommendation[];
  gapSummary: string;
}

export interface QuotaStatus {
  interviewsUsed: number;
  interviewsLimit: number;
  interviewsRemaining: number;
  aiTurnsUsed: number;
  aiTurnsLimit: number;
  aiTurnsRemaining: number;
  resetsOnUtc: string;
}

export interface PrepRound {
  id: string;
  seriesId: string;
  roundNumber: number;
  title: string;
  description: string;
  focusTopics: string[];
  recommendedDifficulty: StartingDifficultyLevel;
  roundType?: InterviewType;
  questionCount: number;
  status: 'pending' | 'in_progress' | 'completed';
  interviewSessionId?: string | null;
  score?: number | null;
  adaptedFromRound?: number | null;
  adaptationReason?: string | null;
  createdAt: string;
}

export interface PrepSeries {
  id: string;
  userId: string;
  jobProfileId: string;
  jobProfile: JobProfile;
  resumeId?: string | null;
  resume?: Resume | null;
  title: string;
  summary: string;
  focusAreas: string[];
  isActive: boolean;
  rounds: PrepRound[];
  createdAt: string;
}

export interface ProfileOverviewResponse {
  user: User;
  primaryResume: Resume | null;
  activeSeries: PrepSeries | null;
  quota?: QuotaStatus;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
}

export interface ParsedResumeSummary {
  skills: string[];
  experienceLevel: string;
  highlights: string[];
  education: string[];
}

export interface Resume {
  id: string;
  userId: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  extractedText?: string;
  parsedSummary: ParsedResumeSummary;
  createdAt: string;
}

export interface JobProfile {
  id: string;
  slug: string;
  title: string;
  category: string;
  level: string;
  description: string;
  focusAreas: string[];
  isDefault: boolean;
}

export interface CategoryScores {
  technicalDepth: number;
  communication: number;
  problemSolving: number;
  roleFit: number;
}

export interface StudyTopic {
  topic: string;
  priority: 'high' | 'medium' | 'low';
  reason: string;
  actionPlan: string;
}

export type DifficultyLevel = 'Beginner' | 'Intermediate' | 'Professional' | 'Expert';
export type StartingDifficultyLevel = 'Beginner' | 'Intermediate' | 'Professional';
export type InterviewType = 'technical' | 'behavioral' | 'mixed';

export interface DeliveryMetrics {
  wpm: number;
  energyScore: number;
  fluencyScore: number;
  hedgingCount: number;
  acousticConfidence: number;
}

export interface InterviewMessage {
  id: string;
  sessionId: string;
  role: 'ai' | 'candidate';
  content: string;
  questionTopic?: string | null;
  questionDifficulty?: DifficultyLevel | null;
  turnIndex: number;
  hadScreenContext: boolean;
  hadVideoContext: boolean;
  evaluationNote?: string | null;
  answerScore?: number | null;
  confidenceScore?: number | null;
  deliveryMetrics?: DeliveryMetrics | null;
  createdAt: string;
}

export interface InterviewSession {
  id: string;
  userId: string;
  resumeId?: string | null;
  resume?: Resume | null;
  jobProfileId: string;
  jobProfile: JobProfile;
  status: 'created' | 'in_progress' | 'completed';
  aiProviderMode: 'gemini' | 'mock';
  startingDifficulty: StartingDifficultyLevel;
  currentDifficulty: DifficultyLevel;
  interviewType?: InterviewType;
  averageConfidence?: number | null;
  durationSeconds: number;
  cameraEnabled: boolean;
  screenShareEnabled: boolean;
  totalQuestions: number;
  currentQuestionIndex: number;
  overallScore?: number | null;
  categoryScores?: CategoryScores | null;
  summaryFeedback?: string | null;
  strengths?: string[] | null;
  topicsToPrepare?: StudyTopic[] | null;
  startedAt?: string | null;
  completedAt?: string | null;
  createdAt: string;
  messages?: InterviewMessage[];
}

export interface HealthResponse {
  status: string;
  database: string;
  aiMode: 'gemini' | 'mock';
  timestamp: string;
}
