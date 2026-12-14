export interface User {
  id: string;
  fullName: string;
  email: string;
  targetRole: string | null;
  createdAt: string;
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
