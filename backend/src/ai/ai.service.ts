import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI } from '@google/genai';
import { ParsedResumeSummary } from '../entities/resume.entity.js';
import { JobProfile } from '../entities/job-profile.entity.js';
import {
  CategoryScores,
  type DifficultyLevel,
  StudyTopic,
} from '../entities/interview-session.entity.js';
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
    jobProfile: JobProfile;
    resumeSummary?: ParsedResumeSummary | null;
    resumeText?: string | null;
    totalQuestions: number;
    startingDifficulty?: DifficultyLevel;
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
    const skillsList = params.resumeSummary?.skills?.length
      ? params.resumeSummary.skills.join(', ')
      : params.jobProfile.category;

    const focusAreas = params.jobProfile.focusAreas.length
      ? params.jobProfile.focusAreas
      : ['Core Competency'];
    const recentTopicSet = new Set((params.previousTopics || []).slice(0, 2));
    const freshTopics = focusAreas.filter((f) => !recentTopicSet.has(f));
    const topicPool = freshTopics.length ? freshTopics : focusAreas;
    const chosenFocus = topicPool[Math.floor(Math.random() * topicPool.length)];
    const chosenAngle = angles[Math.floor(Math.random() * angles.length)];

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
        const prompt = `You are a friendly, sharp ${persona} conducting a live video & screen-share interview with ${params.candidateName} for the "${params.jobProfile.title}" (${params.jobProfile.level}) role.
Candidate selected starting difficulty: "${difficulty}" — ${guidance}
All role focus areas: ${focusAreas.join(', ')}.
For THIS Question 1, start specifically with "${chosenFocus}" framed around ${chosenAngle} at the "${difficulty}" level.
Candidate resume skills: ${skillsList}.
Resume excerpt:
${(params.resumeText || 'No resume uploaded').slice(0, 4000)}
${avoidBlock}

Generate a concise, natural spoken opening greeting that starts with "Welcome to PrepPulse" and then asks a fresh, distinct Question 1 of ${params.totalQuestions} tailored to "${difficulty}" difficulty. Keep it conversational (2-4 sentences) so it sounds great read aloud.
Return JSON: { "question": string, "topic": string }`;

        const res = await this.geminiClient.models.generateContent({
          model: this.geminiModel,
          contents: prompt,
          config: {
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
    jobProfile: JobProfile;
    resumeSummary?: ParsedResumeSummary | null;
    history: InterviewMessage[];
    answer: string;
    questionNumber: number;
    totalQuestions: number;
    currentDifficulty: DifficultyLevel;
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
    const focusAreas = params.jobProfile.focusAreas;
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
        const transcript = params.history
          .map((m) => `${m.role === 'ai' ? 'Interviewer' : 'Candidate'}: ${m.content}`)
          .join('\n');

        const avoidBlock = params.previousQuestions?.length
          ? `\nAvoid repeating these previously asked questions from earlier sessions:\n${params.previousQuestions
              .slice(0, 10)
              .map((q) => `- ${q}`)
              .join('\n')}`
          : '';

        const metricsContext = params.deliveryMetrics
          ? `Voice delivery metrics: ${params.deliveryMetrics.wpm ?? 'n/a'} WPM, vocal energy ${params.deliveryMetrics.energyScore ?? 'n/a'}/100, fluency ${params.deliveryMetrics.fluencyScore ?? 'n/a'}/100, hedging phrases ${params.deliveryMetrics.hedgingCount ?? 0}.`
          : 'Candidate answered via text or without mic prosody metrics.';

        const evalPrompt = `You are a senior ${isTech ? 'technical interviewer' : params.jobProfile.category + ' hiring manager'} for "${params.jobProfile.title}" (${params.jobProfile.level}).
Current question difficulty: "${params.currentDifficulty}" (${guidanceMap[params.currentDifficulty]}).
${metricsContext}
Transcript so far:
${transcript}

Candidate's latest answer to Question ${params.questionNumber} of ${params.totalQuestions}:
"${params.answer}"
${params.screenSnapshotBase64 ? 'A live screenshot of the candidate’s shared screen is attached.' : ''}

Evaluate:
1. "answerScore" (0-100) for domain accuracy, depth, and completeness relative to "${params.currentDifficulty}" expectations.
2. "linguisticConfidence" (0-100) reflecting how certain, structured, and decisive the answer is (lower if hesitant/vague/guessing).
3. "evaluationNote" (1 concise coaching sentence).
Return JSON: { "answerScore": number, "linguisticConfidence": number, "evaluationNote": string }`;

        const evalContents: any[] = [{ text: evalPrompt }];
        if (params.screenSnapshotBase64) {
          const cleanBase64 = params.screenSnapshotBase64.replace(/^data:image\/\w+;base64,/, '');
          evalContents.push({
            inlineData: {
              mimeType: 'image/jpeg',
              data: cleanBase64,
            },
          });
        }

        const evalRes = await this.geminiClient.models.generateContent({
          model: this.geminiModel,
          contents: evalContents,
          config: {
            responseMimeType: 'application/json',
            temperature: 0.3,
          },
        });

        const parsedEval = this.safeJsonParse<{
          answerScore?: number;
          linguisticConfidence?: number;
          evaluationNote?: string;
        }>(evalRes.text ?? '');

        if (typeof parsedEval?.answerScore === 'number') {
          const answerScore = this.clampScore(parsedEval.answerScore);
          const confidenceScore = this.blendConfidence(
            parsedEval.linguisticConfidence ?? answerScore,
            params.answer,
            params.deliveryMetrics,
          );
          const progression = this.computeNextDifficulty(
            params.currentDifficulty,
            answerScore,
            confidenceScore,
          );

          if (isFinalQuestion) {
            return {
              answerScore,
              confidenceScore,
              evaluationNote:
                parsedEval.evaluationNote ||
                'Solid response with room for deeper examples.',
              nextDifficulty: progression.nextDifficulty,
              difficultyDirection: progression.direction,
            };
          }

          const transitionHint =
            progression.direction === 'up'
              ? `The candidate answered strongly and confidently, so smoothly step UP difficulty from ${params.currentDifficulty} to ${progression.nextDifficulty}. Briefly acknowledge their strong answer before asking.`
              : progression.direction === 'down'
                ? `The candidate seemed unsure or struggled, so gently step to ${progression.nextDifficulty} difficulty with a supportive, clearer guiding question.`
                : `Keep difficulty at ${progression.nextDifficulty}.`;

          const nextPrompt = `You are a senior ${isTech ? 'technical interviewer' : params.jobProfile.category + ' hiring manager'} for "${params.jobProfile.title}".
Candidate: ${params.candidateName}.
${transitionHint}
Target difficulty for Question ${params.questionNumber + 1} of ${params.totalQuestions}: "${progression.nextDifficulty}" — ${guidanceMap[progression.nextDifficulty]}
Focus topic: "${nextFocus}" via ${nextAngle}.
${avoidBlock}

Transcript including their latest answer:
${transcript}
Candidate: ${params.answer}

Generate the spoken Question ${params.questionNumber + 1} in 2-3 conversational sentences calibrated to "${progression.nextDifficulty}".
Return JSON: { "nextQuestion": string, "nextTopic": string }`;

          const nextRes = await this.geminiClient.models.generateContent({
            model: this.geminiModel,
            contents: nextPrompt,
            config: {
              responseMimeType: 'application/json',
              temperature: 0.85,
            },
          });

          const parsedNext = this.safeJsonParse<{
            nextQuestion?: string;
            nextTopic?: string;
          }>(nextRes.text ?? '');

          return {
            answerScore,
            confidenceScore,
            evaluationNote:
              parsedEval.evaluationNote ||
              'Solid response with room for deeper examples.',
            nextDifficulty: progression.nextDifficulty,
            difficultyDirection: progression.direction,
            nextQuestion:
              parsedNext?.nextQuestion ||
              this.buildAdaptiveMockQuestion(
                progression.nextDifficulty,
                nextFocus,
                params.jobProfile.title,
                params.screenShareEnabled,
                isTech,
              ),
            nextTopic: parsedNext?.nextTopic || nextFocus,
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
    jobProfile: JobProfile;
    resumeSummary?: ParsedResumeSummary | null;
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
        const transcript = params.history
          .map(
            (m) =>
              `${m.role === 'ai' ? 'Interviewer' : 'Candidate'}${m.questionTopic ? ` [${m.questionTopic}]` : ''}: ${m.content}${m.answerScore != null ? ` (Score: ${m.answerScore})` : ''}`,
          )
          .join('\n');

        const prompt = `Produce the final interview scorecard for ${params.candidateName} interviewing for "${params.jobProfile.title}" (${params.jobProfile.level}).
Role focus areas: ${params.jobProfile.focusAreas.join(', ')}
Resume skills: ${(params.resumeSummary?.skills || []).join(', ') || 'Not specified'}
Duration: ${params.durationSeconds} seconds

Transcript:
${transcript}

Return strict JSON:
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
  ] (3-5 concrete study topics tailored to gaps in the answers and job profile)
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

    const prefix =
      progression.direction === 'up'
        ? `Strong and confident answer — let's step up to ${progression.nextDifficulty} level. `
        : progression.direction === 'down'
          ? `No worries at all — let's explore this at a ${progression.nextDifficulty} level first. `
          : '';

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
