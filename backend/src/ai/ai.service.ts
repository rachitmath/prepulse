import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI } from '@google/genai';
import { ParsedResumeSummary } from '../entities/resume.entity.js';
import { JobProfile } from '../entities/job-profile.entity.js';
import { CategoryScores, StudyTopic } from '../entities/interview-session.entity.js';
import { InterviewMessage } from '../entities/interview-message.entity.js';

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
  }): Promise<{ question: string; topic: string }> {
    const firstName = params.candidateName.split(' ')[0] || 'there';
    const skillsList = params.resumeSummary?.skills?.length
      ? params.resumeSummary.skills.join(', ')
      : 'general software engineering';

    if (this.geminiClient) {
      try {
        const prompt = `You are a friendly, sharp senior technical interviewer conducting a live video & screen-share interview with ${params.candidateName} for the "${params.jobProfile.title}" (${params.jobProfile.level}) role.
Role focus areas: ${params.jobProfile.focusAreas.join(', ')}.
Candidate resume skills: ${skillsList}.
Resume excerpt:
${(params.resumeText || 'No resume uploaded').slice(0, 4000)}

Generate a concise, natural spoken opening greeting and Question 1 of ${params.totalQuestions}. Keep it conversational (2-4 sentences) so it sounds great read aloud via text-to-speech.
Return JSON: { "question": string, "topic": string }`;

        const res = await this.geminiClient.models.generateContent({
          model: this.geminiModel,
          contents: prompt,
          config: { responseMimeType: 'application/json' },
        });
        const parsed = this.safeJsonParse<{ question?: string; topic?: string }>(res.text ?? '');
        if (parsed?.question) {
          return {
            question: parsed.question,
            topic: parsed.topic || params.jobProfile.focusAreas[0] || 'Background & Architecture',
          };
        }
      } catch (err) {
        this.logger.warn(`Gemini opening question failed, using mock: ${String(err)}`);
      }
    }

    const focus = params.jobProfile.focusAreas[0] || 'core architecture';
    const resumeHook = params.resumeSummary?.skills?.length
      ? `I noticed ${params.resumeSummary.skills.slice(0, 3).join(', ')} on your resume.`
      : `I'm excited to learn about your background.`;

    return {
      topic: focus,
      question: `Hi ${firstName}, welcome to your ${params.jobProfile.title} mock interview! ${resumeHook} To kick things off, can you walk me through one challenging project you built recently, your specific architectural decisions around ${focus}, and what you would improve if you rebuilt it today?`,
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
    screenSnapshotBase64?: string;
    cameraEnabled: boolean;
    screenShareEnabled: boolean;
  }): Promise<{
    answerScore: number;
    evaluationNote: string;
    nextQuestion?: string;
    nextTopic?: string;
  }> {
    const isFinalQuestion = params.questionNumber >= params.totalQuestions;
    const focusAreas = params.jobProfile.focusAreas;
    const nextFocus = focusAreas[params.questionNumber % Math.max(focusAreas.length, 1)] || 'Problem Solving';

    if (this.geminiClient) {
      try {
        const transcript = params.history
          .map((m) => `${m.role === 'ai' ? 'Interviewer' : 'Candidate'}: ${m.content}`)
          .join('\n');

        const prompt = `You are a senior interviewer for "${params.jobProfile.title}" (${params.jobProfile.level}).
Candidate: ${params.candidateName}
Camera active: ${params.cameraEnabled}, Screen share active: ${params.screenShareEnabled}
Focus areas: ${focusAreas.join(', ')}
Current question ${params.questionNumber} of ${params.totalQuestions}.

Transcript so far:
${transcript}

Candidate's latest answer:
"${params.answer}"

${params.screenSnapshotBase64 ? 'A live screenshot of the candidate’s shared screen is attached. If relevant code, architecture, notes, or diagrams are visible, reference them naturally.' : ''}

Evaluate the latest answer honestly (0-100) and give a 1-sentence internal evaluationNote.
${
  isFinalQuestion
    ? 'This was the final question, so omit nextQuestion or set it to null.'
    : `Also generate Question ${params.questionNumber + 1} of ${params.totalQuestions}, focusing on "${nextFocus}" or probing deeper into what the candidate just said/showed. Keep spoken tone natural (2-3 sentences).`
}
Return JSON: { "answerScore": number, "evaluationNote": string, "nextQuestion": string | null, "nextTopic": string | null }`;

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
          config: { responseMimeType: 'application/json' },
        });

        const parsed = this.safeJsonParse<{
          answerScore?: number;
          evaluationNote?: string;
          nextQuestion?: string | null;
          nextTopic?: string | null;
        }>(res.text ?? '');

        if (typeof parsed?.answerScore === 'number') {
          return {
            answerScore: this.clampScore(parsed.answerScore),
            evaluationNote: parsed.evaluationNote || 'Solid response with room for deeper examples.',
            nextQuestion: isFinalQuestion ? undefined : parsed.nextQuestion || undefined,
            nextTopic: isFinalQuestion ? undefined : parsed.nextTopic || nextFocus,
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
      skills: skills.length ? skills : ['Problem Solving', 'Software Engineering', 'Communication'],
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
      screenShareEnabled: boolean;
    },
    nextFocus: string,
    isFinalQuestion: boolean,
  ) {
    const words = params.answer.trim().split(/\s+/).filter(Boolean).length;
    const hasTechnicalTerms = /(api|database|cache|index|async|scale|test|latency|component|state|docker|auth|tradeoff|metric|complexity|design)/i.test(
      params.answer,
    );
    const baseScore = Math.min(92, 48 + Math.min(28, Math.floor(words / 2.5)) + (hasTechnicalTerms ? 12 : 0));
    const evaluationNote =
      words < 15
        ? 'Answer was quite brief; elaborate with concrete architecture details and measurable outcomes.'
        : hasTechnicalTerms
          ? 'Clear explanation covering relevant technical concepts and practical tradeoffs.'
          : 'Good structure; adding concrete metrics and edge-case handling would strengthen the answer.';

    if (isFinalQuestion) {
      return {
        answerScore: baseScore,
        evaluationNote,
      };
    }

    const mockQuestionsByStep: Record<number, string> = {
      1: `Thanks for sharing that. Looking at ${nextFocus} for a ${params.jobProfile.title} role${params.screenShareEnabled ? ' — feel free to pull up any code or diagram on your shared screen as you explain' : ''}: how do you handle failure modes, edge cases, and performance bottlenecks when traffic spikes 10x?`,
      2: `That makes sense. Next, let's dive into ${nextFocus}: suppose you notice intermittent latency or subtle state bugs in production. Walk me through your step-by-step debugging and observability strategy.`,
      3: `Good point. Thinking about ${nextFocus} and team collaboration: tell me about a time you disagreed with a technical approach or had to refactor legacy code under a tight deadline. How did you validate the change safely?`,
      4: `For our final area on ${nextFocus}: if you had to design a scalable, secure version of an AI interview platform from scratch—covering video/screen capture, low-latency APIs, and PostgreSQL storage—what key tradeoffs would you make?`,
    };

    const nextQuestion =
      mockQuestionsByStep[params.questionNumber] ||
      `Great, let's explore ${nextFocus} next. Can you give a specific example from your experience where you applied ${nextFocus} to solve a complex problem?`;

    return {
      answerScore: baseScore,
      evaluationNote,
      nextQuestion,
      nextTopic: nextFocus,
    };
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
