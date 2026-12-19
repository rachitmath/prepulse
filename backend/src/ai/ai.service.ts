import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI } from '@google/genai';
import { ParsedResumeSummary } from '../entities/resume.entity.js';
import { JobProfile } from '../entities/job-profile.entity.js';
import {
  CategoryScores,
  type DifficultyLevel,
  type StartingDifficultyLevel,
  StudyTopic,
} from '../entities/interview-session.entity.js';

export interface SkillGapRecommendation {
  topic: string;
  reason: string;
  priority: 'high' | 'medium';
}

export interface GeneratedPrepRound {
  roundNumber: number;
  title: string;
  description: string;
  focusTopics: string[];
  recommendedDifficulty: StartingDifficultyLevel;
  questionCount: number;
}
import {
  type DeliveryMetrics,
  InterviewMessage,
} from '../entities/interview-message.entity.js';

const DIFFICULTY_LADDER: DifficultyLevel[] = [
  'Beginner',
  'Intermediate',
  'Professional',
  'Expert',
];

const TECH_CATEGORIES = new Set([
  'engineering',
  'backend',
  'frontend',
  'architecture',
  'ai & ml',
  'infrastructure',
  'data',
  'it',
  'software',
  'devops',
  'cybersecurity',
]);

function isTechCategory(category?: string): boolean {
  if (!category) return false;
  return TECH_CATEGORIES.has(category.trim().toLowerCase());
}

const TECH_DIFFICULTY_GUIDANCE: Record<DifficultyLevel, string> = {
  Beginner:
    'Foundational level: ask clear, approachable questions focusing on core concepts and basic practical usage without intimidating edge cases.',
  Intermediate:
    'Intermediate level: ask practical implementation questions, debugging scenarios, and everyday engineering tradeoffs.',
  Professional:
    'Professional/Senior level: probe production reliability, scalability, performance bottlenecks, and nuanced architectural tradeoffs.',
  Expert:
    'Staff/Expert level: challenge the candidate with high-scale distributed systems design, failure-mode resilience, and deep internals.',
};

const GENERAL_DIFFICULTY_GUIDANCE: Record<DifficultyLevel, string> = {
  Beginner:
    'Foundational level: ask clear, approachable questions covering core domain principles, terminology, and everyday workflow examples.',
  Intermediate:
    'Intermediate level: ask practical case-based questions, prioritization decisions, KPI tradeoffs, and stakeholder collaboration.',
  Professional:
    'Professional/Senior level: probe strategic leadership, cross-functional conflict, ROI/budget tradeoffs, and high-stakes execution.',
  Expert:
    'Executive/Expert level: challenge the candidate with ambiguous organization-wide strategy, risk governance, and complex market/operational turnarounds.',
};

const KNOWN_SKILLS = [
  'TypeScript',
  'JavaScript',
  'Angular',
  'React',
  'Vue',
  'NestJS',
  'Node.js',
  'Express',
  'PostgreSQL',
  'MySQL',
  'MongoDB',
  'Redis',
  'Docker',
  'Kubernetes',
  'AWS',
  'GCP',
  'Azure',
  'Python',
  'Java',
  'Go',
  'GraphQL',
  'REST',
  'WebRTC',
  'Microservices',
  'System Design',
  'CI/CD',
  'Terraform',
  'Machine Learning',
  'PyTorch',
  'SQL',
  'Financial Modeling',
  'FP&A',
  'Valuation',
  'Excel',
  'Budgeting',
  'Forecasting',
  'SEO',
  'Google Analytics',
  'Paid Acquisition',
  'CRM',
  'Salesforce',
  'Pipeline Management',
  'Negotiation',
  'Talent Acquisition',
  'Employee Relations',
  'Figma',
  'UX Research',
  'Design Systems',
  'Supply Chain',
  'Lean Six Sigma',
  'Project Management',
  'Stakeholder Management',
  'HIPAA',
  'Clinical Operations',
];

const TECH_INTERVIEW_ANGLES = [
  'a real-world production debugging scenario',
  'an architecture and engineering tradeoff discussion',
  'a performance bottleneck and scaling challenge',
  'a deep dive into a specific project or skill from their resume',
  'a security, reliability, and edge-case failure scenario',
  'a code quality, testing, and refactoring scenario',
];

const GENERAL_INTERVIEW_ANGLES = [
  'a real-world case study or client scenario',
  'a measurable ROI, KPI, and budget tradeoff discussion',
  'a cross-functional stakeholder alignment challenge',
  'a deep dive into a key achievement or initiative from their resume',
  'a tight-deadline crisis or compliance/risk decision scenario',
  'a process improvement and execution strategy scenario',
];

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly geminiClient: GoogleGenAI | null;
  private readonly geminiModel: string;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('GEMINI_API_KEY')?.trim();
    this.geminiModel =
      this.configService.get<string>('GEMINI_MODEL')?.trim() || 'gemini-2.5-flash';
    if (apiKey) {
      this.geminiClient = new GoogleGenAI({ apiKey });
      this.logger.log(`Gemini AI enabled using model ${this.geminiModel}`);
    } else {
      this.geminiClient = null;
      this.logger.log('GEMINI_API_KEY not set — running in smart Mock/Demo AI mode');
    }
  }

  getProviderMode(): 'gemini' | 'mock' {
    return this.geminiClient ? 'gemini' : 'mock';
  }

  async analyzeResume(text: string): Promise<ParsedResumeSummary> {
    if (this.geminiClient) {
      try {
        const prompt = `Extract structured summary from this resume text. Return JSON with keys:
- skills: string[] (max 15 key technical/domain skills)
- experienceLevel: string (e.g. "Junior (0-2 yrs)", "Mid-Level (2-5 yrs)", "Senior (5+ yrs)")
- highlights: string[] (3-5 concise achievement or project bullets)
- education: string[] (1-3 degrees/certifications)

Resume text:
${text.slice(0, 12000)}`;

        const res = await this.geminiClient.models.generateContent({
          model: this.geminiModel,
          contents: prompt,
          config: { responseMimeType: 'application/json' },
        });
        const parsed = this.safeJsonParse<Partial<ParsedResumeSummary>>(res.text ?? '');
        if (parsed && Array.isArray(parsed.skills)) {
          return {
            skills: parsed.skills.slice(0, 15),
            experienceLevel: parsed.experienceLevel || 'Mid-Level',
            highlights: Array.isArray(parsed.highlights) ? parsed.highlights.slice(0, 5) : [],
            education: Array.isArray(parsed.education) ? parsed.education.slice(0, 3) : [],
          };
        }
      } catch (err) {
        this.logger.warn(`Gemini resume analysis failed, falling back to parser: ${String(err)}`);
      }
    }

    return this.mockAnalyzeResume(text);
  }

  async generateOpeningQuestion(params: {
    candidateName: string;
    targetRole?: string | null;
    jobProfile: JobProfile;
    resumeSummary?: ParsedResumeSummary | null;
    resumeText?: string | null;
    totalQuestions: number;
    startingDifficulty?: DifficultyLevel;
    customFocusTopics?: string[] | null;
    previousQuestions?: string[];
    previousTopics?: string[];
  }): Promise<{ question: string; topic: string; difficulty: DifficultyLevel }> {
    const firstName = params.candidateName.split(' ')[0] || 'there';
    const difficulty: DifficultyLevel = params.startingDifficulty || 'Intermediate';
    const isTech = isTechCategory(params.jobProfile.category);
    const angles = isTech ? TECH_INTERVIEW_ANGLES : GENERAL_INTERVIEW_ANGLES;
    const guidance = (isTech ? TECH_DIFFICULTY_GUIDANCE : GENERAL_DIFFICULTY_GUIDANCE)[
      difficulty
    ];

    const activeAreas = params.customFocusTopics?.length
      ? params.customFocusTopics
      : params.jobProfile.focusAreas;
    const focusAreas = activeAreas.length ? activeAreas : ['Core Competency'];
    const recentTopicSet = new Set((params.previousTopics || []).slice(0, 2));
    const freshTopics = focusAreas.filter((f) => !recentTopicSet.has(f));
    const topicPool = freshTopics.length ? freshTopics : focusAreas;
    const chosenFocus = topicPool[Math.floor(Math.random() * topicPool.length)];
    const chosenAngle = angles[Math.floor(Math.random() * angles.length)];
    const contextBlock = this.buildCandidateContextBlock({
      candidateName: params.candidateName,
      targetRole: params.targetRole,
      jobProfile: params.jobProfile,
      resumeSummary: params.resumeSummary,
      resumeText: params.resumeText,
      maxResumeChars: 4000,
    });

    const avoidBlock = params.previousQuestions?.length
      ? `\nDo NOT repeat or closely paraphrase any of these questions already asked to this candidate in prior sessions:\n${params.previousQuestions
          .slice(0, 12)
          .map((q) => `- ${q}`)
          .join('\n')}`
      : '';

    if (this.geminiClient) {
      try {
        const persona = isTech
          ? 'senior technical interviewer'
          : `senior ${params.jobProfile.category} hiring manager`;
        const prompt = `${contextBlock}

Selected starting difficulty: "${difficulty}" — ${guidance}
For Question 1 of ${params.totalQuestions}, focus on "${chosenFocus}" via ${chosenAngle} at the "${difficulty}" level.
${avoidBlock}

Instructions:
- Open naturally with "Welcome to PrepPulse, ${firstName}!" and a warm 1-sentence human greeting referencing a specific project, skill, or role from their resume/profile if available.
- Transition smoothly into Question 1 in conversational spoken English (use contractions, natural cadence, 2-4 sentences total — ready to be spoken aloud).
Return JSON: { "question": string, "topic": string }`;

        const res = await this.geminiClient.models.generateContent({
          model: this.geminiModel,
          contents: prompt,
          config: {
            systemInstruction: `You are Ava, a warm, perceptive ${persona} conducting a live video call interview. Speak like a real human colleague, never robotic or scripted.`,
            responseMimeType: 'application/json',
            temperature: 0.9,
          },
        });
        const parsed = this.safeJsonParse<{ question?: string; topic?: string }>(res.text ?? '');
        if (parsed?.question) {
          return {
            question: this.ensurePrepPulseWelcome(parsed.question),
            topic: parsed.topic || chosenFocus,
            difficulty,
          };
        }
      } catch (err) {
        this.logger.warn(`Gemini opening question failed, using mock: ${String(err)}`);
      }
    }

    const resumeHook = params.resumeSummary?.skills?.length
      ? `I noticed ${params.resumeSummary.skills.slice(0, 3).join(', ')} on your resume.`
      : `I'm excited to learn about your background.`;

    const questionByDifficulty: Record<DifficultyLevel, string> = {
      Beginner: `Welcome to PrepPulse, ${firstName}! Let's begin your ${params.jobProfile.title} practice interview. ${resumeHook} Let's start comfortably with the fundamentals of ${chosenFocus}: in simple terms, why does it matter in this role and how have you applied it?`,
      Intermediate: `Welcome to PrepPulse, ${firstName}! Let's begin your ${params.jobProfile.title} mock interview. ${resumeHook} Let's start with ${chosenFocus} through ${chosenAngle}: can you walk me through a real example from your work and the tradeoffs you weighed?`,
      Professional: `Welcome to PrepPulse, ${firstName}! Let's begin your ${params.jobProfile.title} interview. ${resumeHook} Let's dive into ${chosenFocus} around ${chosenAngle}: how would you lead this under tight constraints and measure success?`,
      Expert: `Welcome to PrepPulse, ${firstName}! Let's jump straight into ${chosenFocus} around ${chosenAngle}: walk me through how you'd drive organization-wide strategy and handle complex high-stakes risks.`,
    };

    return {
      topic: chosenFocus,
      difficulty,
      question: questionByDifficulty[difficulty],
    };
  }

  async evaluateAndGenerateNext(params: {
    candidateName: string;
    targetRole?: string | null;
    jobProfile: JobProfile;
    resumeSummary?: ParsedResumeSummary | null;
    resumeText?: string | null;
    history: InterviewMessage[];
    answer: string;
    questionNumber: number;
    totalQuestions: number;
    currentDifficulty: DifficultyLevel;
    customFocusTopics?: string[] | null;
    deliveryMetrics?: Partial<DeliveryMetrics>;
    screenSnapshotBase64?: string;
    cameraEnabled: boolean;
    screenShareEnabled: boolean;
    previousQuestions?: string[];
  }): Promise<{
    answerScore: number;
    confidenceScore: number;
    evaluationNote: string;
    nextDifficulty: DifficultyLevel;
    difficultyDirection: 'up' | 'down' | 'same';
    nextQuestion?: string;
    nextTopic?: string;
  }> {
    const isFinalQuestion = params.questionNumber >= params.totalQuestions;
    const isTech = isTechCategory(params.jobProfile.category);
    const angles = isTech ? TECH_INTERVIEW_ANGLES : GENERAL_INTERVIEW_ANGLES;
    const guidanceMap = isTech ? TECH_DIFFICULTY_GUIDANCE : GENERAL_DIFFICULTY_GUIDANCE;
    const focusAreas = params.customFocusTopics?.length
      ? params.customFocusTopics
      : params.jobProfile.focusAreas;
    const coveredTopics = new Set(
      params.history
        .map((m) => m.questionTopic?.toLowerCase())
        .filter((t): t is string => Boolean(t)),
    );
    const uncovered = focusAreas.filter(
      (area) => !coveredTopics.has(area.toLowerCase()),
    );
    const candidateTopics = uncovered.length ? uncovered : focusAreas;
    const nextFocus =
      candidateTopics[Math.floor(Math.random() * Math.max(candidateTopics.length, 1))] ||
      'Problem Solving';
    const nextAngle = angles[Math.floor(Math.random() * angles.length)];

    if (this.geminiClient) {
      try {
        const contextBlock = this.buildCandidateContextBlock({
          candidateName: params.candidateName,
          targetRole: params.targetRole,
          jobProfile: params.jobProfile,
          resumeSummary: params.resumeSummary,
          resumeText: params.resumeText,
          maxResumeChars: 2400,
        });

        const transcript = params.history
          .map((m) => `${m.role === 'ai' ? 'Ava' : params.candidateName}: ${m.content}`)
          .join('\n');

        const avoidBlock = params.previousQuestions?.length
          ? `\nAvoid repeating these questions from earlier sessions:\n${params.previousQuestions
              .slice(0, 10)
              .map((q) => `- ${q}`)
              .join('\n')}`
          : '';

        const metricsContext = params.deliveryMetrics
          ? `Voice delivery metrics: ${params.deliveryMetrics.wpm ?? 'n/a'} WPM, vocal energy ${params.deliveryMetrics.energyScore ?? 'n/a'}/100, fluency ${params.deliveryMetrics.fluencyScore ?? 'n/a'}/100, hedging phrases ${params.deliveryMetrics.hedgingCount ?? 0}.`
          : 'Candidate answered via text or without mic prosody metrics.';

        const curIdx = Math.max(0, DIFFICULTY_LADDER.indexOf(params.currentDifficulty));
        const upLevel = DIFFICULTY_LADDER[Math.min(DIFFICULTY_LADDER.length - 1, curIdx + 1)];
        const downLevel = DIFFICULTY_LADDER[Math.max(0, curIdx - 1)];

        const persona = isTech
          ? 'senior technical interviewer'
          : `senior ${params.jobProfile.category} hiring manager`;

        const prompt = `${contextBlock}

Session state:
- Question ${params.questionNumber} of ${params.totalQuestions}
- Current difficulty: "${params.currentDifficulty}" (${guidanceMap[params.currentDifficulty]})
- Camera active: ${params.cameraEnabled}, Screen share active: ${params.screenShareEnabled}
- ${metricsContext}
${avoidBlock}

Conversation so far:
${transcript}

${params.candidateName}'s latest answer:
"${params.answer}"
${params.screenSnapshotBase64 ? 'A live screenshot of the candidate’s shared screen is attached. If relevant code, slides, or notes are visible, react to them naturally.' : ''}

Tasks:
1. Score the answer ("answerScore" 0-100) relative to "${params.currentDifficulty}" expectations.
2. Score "linguisticConfidence" (0-100) based on certainty, structure, and decisiveness.
3. Write a 1-sentence coaching "evaluationNote".
${
  isFinalQuestion
    ? '4. This was the final question — set "nextQuestion": null and "nextTopic": null.'
    : `4. Write Ava's natural spoken response as "nextQuestion" (2-4 sentences):
   - First, react genuinely like a human in a conversation to one specific detail ${params.candidateName} just shared (or gently encourage if they seemed unsure).
   - Adaptive difficulty rule: if answerScore >= 76 and confidence is strong, step UP to "${upLevel}" (${guidanceMap[upLevel]}); if answerScore < 48 and confidence is low, step DOWN to "${downLevel}" (${guidanceMap[downLevel]}); otherwise stay at "${params.currentDifficulty}".
   - Then either ask a natural follow-up probing deeper into what they said / a relevant project or skill from their resume, OR bridge smoothly into "${nextFocus}" (${nextAngle}).
   - Keep it conversational, warm, and ready to speak aloud (use contractions, no bullet lists).`
}

Return strict JSON:
{ "answerScore": number, "linguisticConfidence": number, "evaluationNote": string, "nextQuestion": string | null, "nextTopic": string | null }`;

        const contents: any[] = [{ text: prompt }];
        if (params.screenSnapshotBase64) {
          const cleanBase64 = params.screenSnapshotBase64.replace(/^data:image\/\w+;base64,/, '');
          contents.push({
            inlineData: {
              mimeType: 'image/jpeg',
              data: cleanBase64,
            },
          });
        }

        const res = await this.geminiClient.models.generateContent({
          model: this.geminiModel,
          contents,
          config: {
            systemInstruction: `You are Ava, a warm, empathetic, sharp ${persona} having a natural 1-on-1 video conversation. You know the candidate's resume and target role thoroughly and connect questions to their real experience.`,
            responseMimeType: 'application/json',
            temperature: 0.75,
          },
        });

        const parsed = this.safeJsonParse<{
          answerScore?: number;
          linguisticConfidence?: number;
          evaluationNote?: string;
          nextQuestion?: string | null;
          nextTopic?: string | null;
        }>(res.text ?? '');

        if (typeof parsed?.answerScore === 'number') {
          const answerScore = this.clampScore(parsed.answerScore);
          const confidenceScore = this.blendConfidence(
            parsed.linguisticConfidence ?? answerScore,
            params.answer,
            params.deliveryMetrics,
          );
          const progression = this.computeNextDifficulty(
            params.currentDifficulty,
            answerScore,
            confidenceScore,
          );

          return {
            answerScore,
            confidenceScore,
            evaluationNote:
              parsed.evaluationNote ||
              'Solid response with room for deeper examples.',
            nextDifficulty: progression.nextDifficulty,
            difficultyDirection: progression.direction,
            nextQuestion: isFinalQuestion
              ? undefined
              : parsed.nextQuestion ||
                this.buildAdaptiveMockQuestion(
                  progression.nextDifficulty,
                  nextFocus,
                  params.jobProfile.title,
                  params.screenShareEnabled,
                  isTech,
                ),
            nextTopic: isFinalQuestion
              ? undefined
              : parsed.nextTopic || nextFocus,
          };
        }
      } catch (err) {
        this.logger.warn(`Gemini follow-up failed, using mock evaluator: ${String(err)}`);
      }
    }

    return this.mockEvaluateAndNext(params, nextFocus, isFinalQuestion);
  }

  async generateFinalReport(params: {
    candidateName: string;
    targetRole?: string | null;
    jobProfile: JobProfile;
    resumeSummary?: ParsedResumeSummary | null;
    resumeText?: string | null;
    startingDifficulty?: DifficultyLevel;
    currentDifficulty?: DifficultyLevel;
    history: InterviewMessage[];
    durationSeconds: number;
  }): Promise<{
    overallScore: number;
    categoryScores: CategoryScores;
    summaryFeedback: string;
    strengths: string[];
    topicsToPrepare: StudyTopic[];
  }> {
    if (this.geminiClient) {
      try {
        const contextBlock = this.buildCandidateContextBlock({
          candidateName: params.candidateName,
          targetRole: params.targetRole,
          jobProfile: params.jobProfile,
          resumeSummary: params.resumeSummary,
          resumeText: params.resumeText,
          maxResumeChars: 2000,
        });
        const transcript = params.history
          .map(
            (m) =>
              `${m.role === 'ai' ? 'Interviewer' : 'Candidate'}${m.questionTopic ? ` [${m.questionTopic}]` : ''}: ${m.content}${m.answerScore != null ? ` (Score: ${m.answerScore})` : ''}`,
          )
          .join('\n');

        const prompt = `${contextBlock}

Difficulty progression: ${params.startingDifficulty || 'Intermediate'} -> ${params.currentDifficulty || 'Intermediate'}
Duration: ${params.durationSeconds} seconds

Transcript:
${transcript}

Produce a personalized final interview scorecard referencing the candidate's resume gaps and actual answers. Return strict JSON:
{
  "overallScore": number (0-100),
  "categoryScores": {
    "technicalDepth": number (0-100),
    "communication": number (0-100),
    "problemSolving": number (0-100),
    "roleFit": number (0-100)
  },
  "summaryFeedback": string (3-4 sentences summarizing readiness),
  "strengths": string[] (3-4 specific strengths),
  "topicsToPrepare": [
    {
      "topic": string,
      "priority": "high" | "medium" | "low",
      "reason": string,
      "actionPlan": string
    }
  ] (3-5 concrete study topics tailored to gaps in the answers, resume, and job profile)
}`;

        const res = await this.geminiClient.models.generateContent({
          model: this.geminiModel,
          contents: prompt,
          config: { responseMimeType: 'application/json' },
        });
        const parsed = this.safeJsonParse<{
          overallScore?: number;
          categoryScores?: CategoryScores;
          summaryFeedback?: string;
          strengths?: string[];
          topicsToPrepare?: StudyTopic[];
        }>(res.text ?? '');

        if (typeof parsed?.overallScore === 'number' && parsed.categoryScores) {
          return {
            overallScore: this.clampScore(parsed.overallScore),
            categoryScores: {
              technicalDepth: this.clampScore(parsed.categoryScores.technicalDepth),
              communication: this.clampScore(parsed.categoryScores.communication),
              problemSolving: this.clampScore(parsed.categoryScores.problemSolving),
              roleFit: this.clampScore(parsed.categoryScores.roleFit),
            },
            summaryFeedback: parsed.summaryFeedback || 'Interview completed successfully.',
            strengths: Array.isArray(parsed.strengths) ? parsed.strengths.slice(0, 5) : [],
            topicsToPrepare: Array.isArray(parsed.topicsToPrepare)
              ? parsed.topicsToPrepare.slice(0, 6)
              : [],
          };
        }
      } catch (err) {
        this.logger.warn(`Gemini report generation failed, using mock report: ${String(err)}`);
      }
    }

    return this.mockFinalReport(params);
  }

  private mockAnalyzeResume(text: string): ParsedResumeSummary {
    const lower = text.toLowerCase();
    const skills = KNOWN_SKILLS.filter((skill) => lower.includes(skill.toLowerCase()));
    const yearsMatch = text.match(/(\d+)\+?\s*(?:years?|yrs?)/i);
    const years = yearsMatch ? Number(yearsMatch[1]) : 0;
    const experienceLevel =
      years >= 6 ? `Senior (${years}+ yrs)` : years >= 2 ? `Mid-Level (${years}+ yrs)` : 'Entry / Junior';

    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 24 && l.length < 180);

    const education = lines
      .filter((l) => /bachelor|master|b\.?tech|m\.?tech|b\.?s\.?|m\.?s\.?|university|degree/i.test(l))
      .slice(0, 3);

    const highlights = lines
      .filter((l) => !education.includes(l))
      .slice(0, 4);

    return {
      skills: skills.length ? skills : ['Problem Solving', 'Domain Execution', 'Communication'],
      experienceLevel,
      highlights: highlights.length
        ? highlights
        : ['Uploaded resume parsed successfully and ready for tailored questioning.'],
      education,
    };
  }

  private mockEvaluateAndNext(
    params: {
      jobProfile: JobProfile;
      resumeSummary?: ParsedResumeSummary | null;
      answer: string;
      questionNumber: number;
      totalQuestions: number;
      currentDifficulty: DifficultyLevel;
      deliveryMetrics?: Partial<DeliveryMetrics>;
      screenShareEnabled: boolean;
    },
    nextFocus: string,
    isFinalQuestion: boolean,
  ) {
    const words = params.answer.trim().split(/\s+/).filter(Boolean).length;
    const isTech = isTechCategory(params.jobProfile.category);
    const hasDomainTerms = /(api|database|cache|index|async|scale|test|latency|component|state|docker|auth|tradeoff|metric|complexity|design|partition|queue|shard|consistency|revenue|roi|kpi|budget|forecast|valuation|stakeholder|pipeline|conversion|campaign|compliance|workflow|risk|margin|strategy)/i.test(
      params.answer,
    );
    const answerScore = Math.min(
      95,
      46 + Math.min(30, Math.floor(words / 2)) + (hasDomainTerms ? 15 : 0),
    );
    const linguisticConfidence = Math.min(
      94,
      50 + Math.min(28, Math.floor(words / 2.2)) + (hasDomainTerms ? 10 : 0),
    );
    const confidenceScore = this.blendConfidence(
      linguisticConfidence,
      params.answer,
      params.deliveryMetrics,
    );
    const progression = this.computeNextDifficulty(
      params.currentDifficulty,
      answerScore,
      confidenceScore,
    );

    const evaluationNote =
      words < 15
        ? 'Answer was quite brief; elaborate with concrete examples and measurable outcomes.'
        : hasDomainTerms
          ? `Clear ${params.currentDifficulty}-level explanation (${confidenceScore}% confidence) covering relevant tradeoffs.`
          : 'Good structure; adding concrete metrics and real-world impact would strengthen the answer.';

    if (isFinalQuestion) {
      return {
        answerScore,
        confidenceScore,
        evaluationNote,
        nextDifficulty: progression.nextDifficulty,
        difficultyDirection: progression.direction,
      };
    }

    const resumeSkill = params.resumeSummary?.skills?.[0];
    const resumeBridge =
      resumeSkill && params.questionNumber === 1
        ? `connecting that with your ${resumeSkill} background, `
        : '';

    const prefix =
      progression.direction === 'up'
        ? `That's a really solid and confident explanation — let's step up to ${progression.nextDifficulty} level, ${resumeBridge}`
        : progression.direction === 'down'
          ? `No worries at all, let's take a step back to ${progression.nextDifficulty} level — `
          : words >= 20
            ? `Got it, thanks for walking through that — ${resumeBridge}`
            : `Thanks for sharing — `;

    const nextQuestion =
      prefix +
      this.buildAdaptiveMockQuestion(
        progression.nextDifficulty,
        nextFocus,
        params.jobProfile.title,
        params.screenShareEnabled,
        isTech,
      );

    return {
      answerScore,
      confidenceScore,
      evaluationNote,
      nextDifficulty: progression.nextDifficulty,
      difficultyDirection: progression.direction,
      nextQuestion,
      nextTopic: nextFocus,
    };
  }

  private buildAdaptiveMockQuestion(
    difficulty: DifficultyLevel,
    focus: string,
    roleTitle: string,
    screenShareEnabled: boolean,
    isTech = true,
  ): string {
    const screenHint = screenShareEnabled
      ? ' (feel free to use your shared screen to illustrate)'
      : '';
    if (!isTech) {
      switch (difficulty) {
        case 'Beginner':
          return `Focusing on ${focus} for ${roleTitle}${screenHint}: can you walk me through the core concepts and a straightforward example from your experience?`;
        case 'Intermediate':
          return `Moving to ${focus}${screenHint}: tell me about a project or initiative you led, the key metrics you tracked, and how you handled obstacles.`;
        case 'Professional':
          return `At a ${difficulty} level on ${focus}${screenHint}: suppose targets slip or stakeholders disagree on priorities—how do you diagnose the root cause and realign execution?`;
        case 'Expert':
          return `Let's push into ${difficulty} territory on ${focus}${screenHint}: how would you design a cross-functional strategy across competing budgets, compliance risks, and executive goals?`;
      }
    }
    switch (difficulty) {
      case 'Beginner':
        return `Focusing on ${focus} for ${roleTitle}${screenHint}: can you explain the core building blocks in plain terms and give a simple example of when you'd use it?`;
      case 'Intermediate':
        return `Moving to ${focus}${screenHint}: walk me through how you would structure this in production, including error handling and a common pitfall you've seen.`;
      case 'Professional':
        return `At a ${difficulty} level on ${focus}${screenHint}: suppose traffic spikes 10x and latency degrades—how would you isolate the bottleneck and weigh caching or scaling tradeoffs?`;
      case 'Expert':
        return `Let's push into ${difficulty} territory on ${focus}${screenHint}: how would you design this across multi-region failure domains with strict consistency and backpressure guarantees?`;
    }
  }

  private blendConfidence(
    linguisticConfidence: number,
    answerText: string,
    deliveryMetrics?: Partial<DeliveryMetrics>,
  ): number {
    const hedges = (
      answerText.match(
        /\b(maybe|i think|not sure|probably|kind of|sort of|i guess|don't know|umm+|uh+)\b/gi,
      ) || []
    ).length;
    const adjustedLinguistic = this.clampScore(linguisticConfidence - hedges * 4);

    if (typeof deliveryMetrics?.acousticConfidence === 'number') {
      return this.clampScore(
        adjustedLinguistic * 0.6 + deliveryMetrics.acousticConfidence * 0.4,
      );
    }
    return adjustedLinguistic;
  }

  private computeNextDifficulty(
    current: DifficultyLevel,
    answerScore: number,
    confidenceScore: number,
  ): { nextDifficulty: DifficultyLevel; direction: 'up' | 'down' | 'same' } {
    const idx = Math.max(0, DIFFICULTY_LADDER.indexOf(current));
    if (answerScore >= 76 && confidenceScore >= 68 && idx < DIFFICULTY_LADDER.length - 1) {
      return { nextDifficulty: DIFFICULTY_LADDER[idx + 1], direction: 'up' };
    }
    if (answerScore < 48 && confidenceScore < 52 && idx > 0) {
      return { nextDifficulty: DIFFICULTY_LADDER[idx - 1], direction: 'down' };
    }
    return { nextDifficulty: current, direction: 'same' };
  }

  private mockFinalReport(params: {
    jobProfile: JobProfile;
    resumeSummary?: ParsedResumeSummary | null;
    history: InterviewMessage[];
  }) {
    const candidateAnswers = params.history.filter((m) => m.role === 'candidate');
    const avgAnswerScore = candidateAnswers.length
      ? Math.round(
          candidateAnswers.reduce((sum, m) => sum + (m.answerScore ?? 70), 0) /
            candidateAnswers.length,
        )
      : 65;

    const avgWords = candidateAnswers.length
      ? Math.round(
          candidateAnswers.reduce(
            (sum, m) => sum + m.content.trim().split(/\s+/).filter(Boolean).length,
            0,
          ) / candidateAnswers.length,
        )
      : 20;

    const communication = this.clampScore(avgWords >= 35 ? avgAnswerScore + 6 : avgAnswerScore - 4);
    const technicalDepth = this.clampScore(avgAnswerScore);
    const problemSolving = this.clampScore(avgAnswerScore - 2);
    const roleFit = this.clampScore(
      params.resumeSummary?.skills?.length ? avgAnswerScore + 4 : avgAnswerScore - 5,
    );
    const overallScore = Math.round(
      (technicalDepth + communication + problemSolving + roleFit) / 4,
    );

    const resumeSkillsLower = new Set(
      (params.resumeSummary?.skills || []).map((s) => s.toLowerCase()),
    );
    const gapTopics = params.jobProfile.focusAreas.filter(
      (area) => !resumeSkillsLower.has(area.toLowerCase()),
    );

    const prioritizedTopics: StudyTopic[] = (
      gapTopics.length ? gapTopics : params.jobProfile.focusAreas
    )
      .slice(0, 4)
      .map((topic, index) => ({
        topic,
        priority: index === 0 ? 'high' : index === 1 ? 'high' : 'medium',
        reason: `Core requirement for ${params.jobProfile.title} (${params.jobProfile.level}) where deeper examples, tradeoffs, and edge cases can lift your score.`,
        actionPlan: `Practice 2-3 real-world scenarios on ${topic}, explain concrete metrics/tradeoffs out loud, and walk through code or architecture diagrams while screen sharing.`,
      }));

    if (avgWords < 25) {
      prioritizedTopics.unshift({
        topic: 'Structured STAR & Architecture Storytelling',
        priority: 'high',
        reason: 'Several answers were brief; interviewers look for context, tradeoffs, and measurable impact.',
        actionPlan: 'Use Situation → Task → Architectural Decision → Measurable Result for every technical story (60-90 seconds per answer).',
      });
    }

    const strengths = [
      `Completed ${candidateAnswers.length} interview turns for ${params.jobProfile.title}.`,
      params.resumeSummary?.skills?.length
        ? `Demonstrated relevant background across ${params.resumeSummary.skills.slice(0, 4).join(', ')}.`
        : 'Engaged directly with role-specific questions.',
      communication >= 72
        ? 'Clear, steady verbal communication throughout the session.'
        : 'Concise responses that stayed focused on the prompt.',
    ];

    return {
      overallScore,
      categoryScores: {
        technicalDepth,
        communication,
        problemSolving,
        roleFit,
      },
      summaryFeedback: `You scored ${overallScore}/100 for the ${params.jobProfile.title} (${params.jobProfile.level}) mock interview. Your strongest area was ${
        communication >= technicalDepth ? 'communication clarity' : 'technical reasoning'
      }, and focusing on ${prioritizedTopics[0]?.topic || 'system tradeoffs'} will significantly boost your interview readiness.`,
      strengths,
      topicsToPrepare: prioritizedTopics.slice(0, 5),
    };
  }

  async analyzeSkillGaps(params: {
    currentRole: string;
    targetJobProfile: JobProfile;
    experienceYears?: number;
    resumeSummary?: ParsedResumeSummary | null;
    resumeText?: string | null;
  }): Promise<{
    transferableSkills: string[];
    recommendedImprovements: SkillGapRecommendation[];
    gapSummary: string;
  }> {
    const isTech = isTechCategory(params.targetJobProfile.category);
    const resumeSkills = params.resumeSummary?.skills || [];

    if (this.geminiClient) {
      try {
        const prompt = `A candidate is preparing for a career transition or interview upgrade.
Current Role: "${params.currentRole}" (${params.experienceYears ?? 'unknown'} years experience)
Target Role: "${params.targetJobProfile.title}" (${params.targetJobProfile.category} - ${params.targetJobProfile.level})
Target Role Description: ${params.targetJobProfile.description}
Target Focus Areas: ${params.targetJobProfile.focusAreas.join(', ')}
Extracted Resume Skills: ${resumeSkills.join(', ') || 'None extracted'}
Resume Highlights: ${(params.resumeSummary?.highlights || []).join(' | ') || 'None'}
Resume Excerpt: ${(params.resumeText || '').slice(0, 3500)}

Compare what the candidate already brings vs. what "${params.targetJobProfile.title}" demands (including foundational gaps like Data Structures & Algorithms, System Design, Python, or SQL if relevant to a role switch).
Return strict JSON:
{
  "transferableSkills": string[] (3-6 skills/strengths from their current role/resume that carry over well),
  "recommendedImprovements": [
    {
      "topic": string (concise 2-5 word topic name),
      "reason": string (1 crisp sentence explaining why this bridges their current role to the target role),
      "priority": "high" | "medium"
    }
  ] (5-7 prioritized areas to prepare),
  "gapSummary": string (2-3 encouraging sentences explaining their bridge strategy)
}`;

        const res = await this.geminiClient.models.generateContent({
          model: this.geminiModel,
          contents: prompt,
          config: { responseMimeType: 'application/json', temperature: 0.4 },
        });
        const parsed = this.safeJsonParse<{
          transferableSkills?: string[];
          recommendedImprovements?: SkillGapRecommendation[];
          gapSummary?: string;
        }>(res.text ?? '');

        if (
          Array.isArray(parsed?.recommendedImprovements) &&
          parsed.recommendedImprovements.length > 0
        ) {
          return {
            transferableSkills: Array.isArray(parsed.transferableSkills)
              ? parsed.transferableSkills.slice(0, 8)
              : resumeSkills.slice(0, 5),
            recommendedImprovements: parsed.recommendedImprovements
              .slice(0, 8)
              .map((r) => ({
                topic: r.topic,
                reason: r.reason,
                priority: r.priority === 'medium' ? 'medium' : 'high',
              })),
            gapSummary:
              parsed.gapSummary ||
              `Your ${params.currentRole} background gives you a strong foundation as you bridge the remaining skills for ${params.targetJobProfile.title}.`,
          };
        }
      } catch (err) {
        this.logger.warn(`Gemini skill-gap analysis failed, using fallback: ${String(err)}`);
      }
    }

    const resumeLower = new Set(resumeSkills.map((s) => s.toLowerCase()));
    const transferableSkills = resumeSkills.length
      ? resumeSkills.slice(0, 5)
      : [params.currentRole, 'Problem Solving', 'Stakeholder Communication'];

    const gaps = params.targetJobProfile.focusAreas.filter(
      (f) => !resumeLower.has(f.toLowerCase()),
    );
    const fundamentalExtras = isTech
      ? ['Data Structures & Algorithms', 'System Design', 'Databases & SQL']
      : ['Structured Case Framing', 'Metrics & ROI Analysis'];

    const combinedTopics = Array.from(new Set([...gaps, ...fundamentalExtras])).slice(0, 6);
    const recommendedImprovements: SkillGapRecommendation[] = combinedTopics.map(
      (topic, idx) => ({
        topic,
        priority: idx < 3 ? 'high' : 'medium',
        reason: `Key bridge area moving from ${params.currentRole} into ${params.targetJobProfile.title}.`,
      }),
    );

    return {
      transferableSkills,
      recommendedImprovements,
      gapSummary: `Moving from ${params.currentRole} to ${params.targetJobProfile.title}, you can leverage your ${transferableSkills.slice(0, 3).join(', ')} background while focusing first on ${combinedTopics.slice(0, 3).join(', ')}.`,
    };
  }

  async generatePrepSeriesPlan(params: {
    candidateName: string;
    currentRole: string;
    targetJobProfile: JobProfile;
    experienceYears?: number;
    preferredDifficulty: StartingDifficultyLevel;
    focusImprovementAreas: string[];
    transferableSkills: string[];
    resumeSummary?: ParsedResumeSummary | null;
  }): Promise<{
    title: string;
    summary: string;
    rounds: GeneratedPrepRound[];
  }> {
    const focusPool = params.focusImprovementAreas.length
      ? params.focusImprovementAreas
      : params.targetJobProfile.focusAreas;

    if (this.geminiClient) {
      try {
        const prompt = `Design a structured 5-round Mock Interview Prep Series for ${params.candidateName}.
Current Role: ${params.currentRole} (${params.experienceYears ?? 'unknown'} years experience)
Target Role: ${params.targetJobProfile.title} (${params.targetJobProfile.category} - ${params.targetJobProfile.level})
Preferred Starting Difficulty: ${params.preferredDifficulty}
Transferable Strengths: ${params.transferableSkills.join(', ') || 'General experience'}
Candidate's Priority Areas to Improve: ${focusPool.join(', ')}
Target Job Focus Areas: ${params.targetJobProfile.focusAreas.join(', ')}

Create 5 progressive rounds ordered from foundational gap-building to full role simulation:
- Round 1: Core gap warmup (${params.preferredDifficulty === 'Professional' ? 'Intermediate' : params.preferredDifficulty})
- Rounds 2-3: Targeted deep dives on the candidate's weakest / selected improvement areas
- Round 4: System/Strategy & Design round connecting their past experience to the target role
- Round 5: Full End-to-End Mock Interview Simulation

Return strict JSON:
{
  "title": string (e.g. "Full-Stack Developer → AI Engineer Prep Series"),
  "summary": string (2 sentences explaining the 5-round progression),
  "rounds": [
    {
      "roundNumber": number (1..5),
      "title": string (e.g. "Python & DSA Foundations"),
      "description": string (1-2 sentences on what this round tests),
      "focusTopics": string[] (2-3 specific focus topics for this round),
      "recommendedDifficulty": "Beginner" | "Intermediate" | "Professional",
      "questionCount": number (4 or 5)
    }
  ]
}`;

        const res = await this.geminiClient.models.generateContent({
          model: this.geminiModel,
          contents: prompt,
          config: { responseMimeType: 'application/json', temperature: 0.5 },
        });
        const parsed = this.safeJsonParse<{
          title?: string;
          summary?: string;
          rounds?: GeneratedPrepRound[];
        }>(res.text ?? '');

        if (Array.isArray(parsed?.rounds) && parsed.rounds.length >= 3) {
          const validRounds = parsed.rounds.slice(0, 6).map((r, idx) => ({
            roundNumber: idx + 1,
            title: r.title || `Round ${idx + 1}`,
            description: r.description || 'Focused mock interview round.',
            focusTopics:
              Array.isArray(r.focusTopics) && r.focusTopics.length
                ? r.focusTopics.slice(0, 4)
                : focusPool.slice(0, 2),
            recommendedDifficulty: (['Beginner', 'Intermediate', 'Professional'].includes(
              r.recommendedDifficulty,
            )
              ? r.recommendedDifficulty
              : params.preferredDifficulty) as StartingDifficultyLevel,
            questionCount:
              typeof r.questionCount === 'number' && r.questionCount >= 3 && r.questionCount <= 7
                ? Math.round(r.questionCount)
                : 5,
          }));
          return {
            title:
              parsed.title ||
              `${params.currentRole} → ${params.targetJobProfile.title} Prep Series`,
            summary:
              parsed.summary ||
              `A 5-round progressive roadmap tailored to your ${params.currentRole} background and target ${params.targetJobProfile.title} role.`,
            rounds: validRounds,
          };
        }
      } catch (err) {
        this.logger.warn(`Gemini prep series generation failed, using fallback: ${String(err)}`);
      }
    }

    const pickTopics = (startIdx: number, count = 2) => {
      const merged = Array.from(
        new Set([...focusPool, ...params.targetJobProfile.focusAreas]),
      );
      const out: string[] = [];
      for (let i = 0; i < count; i++) {
        out.push(merged[(startIdx + i) % merged.length]);
      }
      return out;
    };

    const step1Diff: StartingDifficultyLevel =
      params.preferredDifficulty === 'Professional' ? 'Intermediate' : params.preferredDifficulty;
    const step2Diff: StartingDifficultyLevel =
      params.preferredDifficulty === 'Beginner' ? 'Beginner' : 'Intermediate';
    const finalDiff: StartingDifficultyLevel =
      params.preferredDifficulty === 'Beginner' ? 'Intermediate' : 'Professional';

    return {
      title: `${params.currentRole} → ${params.targetJobProfile.title} Prep Series`,
      summary: `A 5-round personalized roadmap starting from your key focus areas (${focusPool.slice(0, 3).join(', ')}) and building up to full ${params.targetJobProfile.title} readiness.`,
      rounds: [
        {
          roundNumber: 1,
          title: `Foundations: ${pickTopics(0, 1)[0]}`,
          description: `Warm up core concepts and build confidence around ${pickTopics(0, 2).join(' and ')}.`,
          focusTopics: pickTopics(0, 2),
          recommendedDifficulty: step1Diff,
          questionCount: 4,
        },
        {
          roundNumber: 2,
          title: `Core Bridge: ${pickTopics(1, 1)[0]}`,
          description: `Apply practical problem solving in ${pickTopics(1, 2).join(' and ')} tailored to your background.`,
          focusTopics: pickTopics(1, 2),
          recommendedDifficulty: step2Diff,
          questionCount: 5,
        },
        {
          roundNumber: 3,
          title: `Deep Dive: ${pickTopics(2, 1)[0]}`,
          description: `Probe edge cases, tradeoffs, and measurable outcomes across ${pickTopics(2, 2).join(' and ')}.`,
          focusTopics: pickTopics(2, 2),
          recommendedDifficulty: params.preferredDifficulty,
          questionCount: 5,
        },
        {
          roundNumber: 4,
          title: 'Architecture & Role Scenarios',
          description: `Connect your ${params.currentRole} strengths with end-to-end ${params.targetJobProfile.title} decision making.`,
          focusTopics: pickTopics(3, 3),
          recommendedDifficulty: finalDiff,
          questionCount: 5,
        },
        {
          roundNumber: 5,
          title: 'Full Role Simulation',
          description: `Complete mixed-topic interview simulating a real ${params.targetJobProfile.title} loop.`,
          focusTopics: Array.from(
            new Set([...focusPool.slice(0, 2), ...params.targetJobProfile.focusAreas.slice(0, 2)]),
          ),
          recommendedDifficulty: finalDiff,
          questionCount: 5,
        },
      ],
    };
  }

  private buildCandidateContextBlock(params: {
    candidateName: string;
    targetRole?: string | null;
    jobProfile: JobProfile;
    resumeSummary?: ParsedResumeSummary | null;
    resumeText?: string | null;
    maxResumeChars: number;
  }): string {
    const skills = params.resumeSummary?.skills?.length
      ? params.resumeSummary.skills.join(', ')
      : 'Not specified';
    const highlights = params.resumeSummary?.highlights?.length
      ? params.resumeSummary.highlights.map((h) => `  - ${h}`).join('\n')
      : '  - Not specified';
    const education = params.resumeSummary?.education?.length
      ? params.resumeSummary.education.join('; ')
      : 'Not specified';
    const resumeExcerpt = params.resumeText?.trim()
      ? params.resumeText.trim().slice(0, params.maxResumeChars)
      : 'No full resume text uploaded.';

    return `Candidate Profile:
- Name: ${params.candidateName}${params.targetRole ? `\n- Candidate Stated Target Role: ${params.targetRole}` : ''}
- Experience Level (from resume): ${params.resumeSummary?.experienceLevel || 'Not specified'}
- Extracted Skills: ${skills}
- Education: ${education}
- Resume Highlights:
${highlights}
- Resume Excerpt:
${resumeExcerpt}

Target Job Profile:
- Role: ${params.jobProfile.title} (${params.jobProfile.level})
- Industry / Category: ${params.jobProfile.category}
- Role Description: ${params.jobProfile.description}
- Core Focus Areas: ${params.jobProfile.focusAreas.join(', ')}`;
  }

  private ensurePrepPulseWelcome(question: string): string {
    const trimmed = question.trim();
    if (/welcome to preppulse/i.test(trimmed)) {
      return trimmed;
    }
    return `Welcome to PrepPulse! ${trimmed}`;
  }

  private clampScore(value: number): number {
    return Math.max(25, Math.min(98, Math.round(value)));
  }

  private safeJsonParse<T>(raw: string): T | null {
    try {
      const cleaned = raw
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```$/, '')
        .trim();
      return JSON.parse(cleaned) as T;
    } catch {
      return null;
    }
  }
}
