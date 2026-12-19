import { ConfigService } from '@nestjs/config';
import { AiService } from './ai.service.js';
import { JobProfile } from '../entities/job-profile.entity.js';
import { InterviewMessage } from '../entities/interview-message.entity.js';

describe('AiService (Mock Fallback Mode)', () => {
  let service: AiService;

  const sampleProfile: JobProfile = {
    id: 'profile-1',
    slug: 'fullstack-angular-nestjs',
    title: 'Full-Stack Engineer (Angular & NestJS)',
    category: 'Engineering',
    level: 'Senior',
    description: 'Full-stack SaaS role',
    focusAreas: ['Angular Signals', 'NestJS Architecture', 'PostgreSQL Indexing'],
    isDefault: true,
    createdAt: new Date(),
  };

  beforeEach(() => {
    const mockConfig = {
      get: () => '',
    } as unknown as ConfigService;
    service = new AiService(mockConfig);
  });

  it('extracts skills and experience from resume text', async () => {
    const summary = await service.analyzeResume(
      'Senior Software Engineer with 6+ years of experience building Angular, NestJS, TypeScript, and PostgreSQL SaaS platforms.\nBachelor of Technology in Computer Science.',
    );

    expect(summary.skills).toEqual(
      expect.arrayContaining(['Angular', 'NestJS', 'TypeScript', 'PostgreSQL']),
    );
    expect(summary.experienceLevel).toContain('Senior');
  });

  it('generates personalized opening question and final report with study topics', async () => {
    const opening = await service.generateOpeningQuestion({
      candidateName: 'Alex Mercer',
      jobProfile: sampleProfile,
      resumeSummary: {
        skills: ['Angular', 'TypeScript'],
        experienceLevel: 'Mid-Level',
        highlights: ['Built SaaS dashboard'],
        education: [],
      },
      startingDifficulty: 'Beginner',
      totalQuestions: 5,
    });

    expect(opening.question).toContain('Welcome to PrepPulse');
    expect(opening.question).toContain('Alex');
    expect(opening.topic).toBeTruthy();
    expect(opening.difficulty).toBe('Beginner');

    const evalRes = await service.evaluateAndGenerateNext({
      candidateName: 'Alex Mercer',
      jobProfile: sampleProfile,
      history: [],
      answer:
        'I designed a modular NestJS API backed by PostgreSQL with composite indexed queries, Redis read-through caching, async message queues, and strict latency SLO metrics to cut p95 latency by 45% across distributed services.',
      questionNumber: 1,
      totalQuestions: 5,
      currentDifficulty: 'Beginner',
      deliveryMetrics: {
        wpm: 135,
        energyScore: 84,
        fluencyScore: 86,
        hedgingCount: 0,
        acousticConfidence: 85,
      },
      cameraEnabled: true,
      screenShareEnabled: true,
    });

    expect(evalRes.answerScore).toBeGreaterThanOrEqual(76);
    expect(evalRes.confidenceScore).toBeGreaterThanOrEqual(68);
    expect(evalRes.nextDifficulty).toBe('Intermediate');
    expect(evalRes.difficultyDirection).toBe('up');
    expect(evalRes.nextQuestion).toBeTruthy();

    const history = [
      {
        id: 'm1',
        sessionId: 's1',
        role: 'ai',
        content: opening.question,
        turnIndex: 1,
        hadScreenContext: true,
        hadVideoContext: true,
        createdAt: new Date(),
      },
      {
        id: 'm2',
        sessionId: 's1',
        role: 'candidate',
        content:
          'I used PostgreSQL composite indexes, connection pooling, and NestJS guards with JWT.',
        turnIndex: 2,
        hadScreenContext: true,
        hadVideoContext: true,
        answerScore: evalRes.answerScore,
        createdAt: new Date(),
      },
    ] as InterviewMessage[];

    const report = await service.generateFinalReport({
      candidateName: 'Alex Mercer',
      jobProfile: sampleProfile,
      resumeSummary: {
        skills: ['Angular', 'TypeScript'],
        experienceLevel: 'Mid-Level',
        highlights: [],
        education: [],
      },
      history,
      durationSeconds: 320,
    });

    expect(report.overallScore).toBeGreaterThan(0);
    expect(report.overallScore).toBeLessThanOrEqual(100);
    expect(report.topicsToPrepare.length).toBeGreaterThan(0);
  });

  it('adapts questioning and skill parsing for non-IT domains like Finance', async () => {
    const financeProfile: JobProfile = {
      id: 'profile-fin',
      slug: 'financial-analyst-fpa',
      title: 'Financial Analyst (FP&A & Valuation)',
      category: 'Finance',
      level: 'Mid-Level / Senior',
      description: 'FP&A and valuation role',
      focusAreas: ['3-Statement Financial Modeling', 'Budgeting & Cash Flow Forecasting'],
      isDefault: true,
      createdAt: new Date(),
    };

    const summary = await service.analyzeResume(
      'Senior FP&A Analyst with 5 years of Financial Modeling, Excel, Budgeting, and Forecasting experience.',
    );
    expect(summary.skills).toEqual(
      expect.arrayContaining(['Financial Modeling', 'Excel', 'Budgeting', 'Forecasting']),
    );

    const opening = await service.generateOpeningQuestion({
      candidateName: 'Priya',
      jobProfile: financeProfile,
      resumeSummary: summary,
      startingDifficulty: 'Intermediate',
      totalQuestions: 5,
    });
    expect(opening.question).toContain('Welcome to PrepPulse');
    expect(opening.question).toContain('Priya');
    expect(opening.question).not.toContain('distributed systems');
  });

  it('detects skill gaps and generates a 5-round prep series for career switchers', async () => {
    const aiRole: JobProfile = {
      id: 'profile-ai',
      slug: 'ai-llm-engineer',
      title: 'AI / LLM Application Engineer',
      category: 'AI & ML',
      level: 'Mid-Level / Senior',
      description: 'LLM apps, RAG, evaluation, and scalable AI APIs',
      focusAreas: ['LLM Prompt & Schema Design', 'RAG & Vector Retrieval', 'AI Evaluation & Guardrails'],
      isDefault: true,
      createdAt: new Date(),
    };

    const gaps = await service.analyzeSkillGaps({
      currentRole: 'Full-Stack Developer',
      targetJobProfile: aiRole,
      experienceYears: 4,
      resumeSummary: {
        skills: ['TypeScript', 'Angular', 'NestJS', 'PostgreSQL'],
        experienceLevel: 'Mid-Level (4+ yrs)',
        highlights: ['Built REST APIs and Angular dashboards'],
        education: [],
      },
    });

    expect(gaps.transferableSkills).toContain('TypeScript');
    expect(gaps.recommendedImprovements.length).toBeGreaterThan(2);

    const series = await service.generatePrepSeriesPlan({
      candidateName: 'Rachit',
      currentRole: 'Full-Stack Developer',
      targetJobProfile: aiRole,
      experienceYears: 4,
      preferredDifficulty: 'Intermediate',
      focusImprovementAreas: ['Data Structures & Algorithms', 'System Design', 'Python', 'RAG & Vector Retrieval'],
      transferableSkills: gaps.transferableSkills,
    });

    expect(series.rounds.length).toBe(5);
    expect(series.rounds[0].roundType).toBe('behavioral');
    expect(series.rounds[0].focusTopics.length).toBeGreaterThan(0);
  });

  it('runs behavioral & experience rounds starting with Tell me about yourself', async () => {
    const opening = await service.generateOpeningQuestion({
      candidateName: 'Rachit Mathur',
      targetRole: 'AI Engineer',
      jobProfile: sampleProfile,
      resumeSummary: {
        skills: ['TypeScript', 'Angular', 'NestJS'],
        experienceLevel: 'Mid-Level',
        highlights: ['Led SaaS interview platform architecture'],
        education: [],
      },
      startingDifficulty: 'Intermediate',
      interviewType: 'behavioral',
      totalQuestions: 4,
    });

    expect(opening.question).toContain('Welcome to PrepPulse');
    expect(opening.question).toMatch(/tell(ing)? me.*about yourself/i);
    expect(opening.topic).toContain('Tell Me About Yourself');

    const followUp = await service.evaluateAndGenerateNext({
      candidateName: 'Rachit Mathur',
      targetRole: 'AI Engineer',
      jobProfile: sampleProfile,
      history: [
        {
          id: 'b1',
          sessionId: 'sb1',
          role: 'ai',
          content: opening.question,
          questionTopic: opening.topic,
          turnIndex: 1,
          hadScreenContext: false,
          hadVideoContext: true,
          createdAt: new Date(),
        },
      ] as InterviewMessage[],
      answer:
        'Over the past four years I led full-stack delivery for our SaaS product, collaborated with product stakeholders during tight deadlines, resolved cross-team architecture disagreements, and improved onboarding conversion metrics by 28 percent.',
      questionNumber: 1,
      totalQuestions: 4,
      currentDifficulty: 'Intermediate',
      interviewType: 'behavioral',
      deliveryMetrics: {
        wpm: 140,
        energyScore: 82,
        fluencyScore: 84,
        hedgingCount: 0,
        acousticConfidence: 83,
      },
      cameraEnabled: true,
      screenShareEnabled: false,
    });

    expect(followUp.answerScore).toBeGreaterThanOrEqual(76);
    expect(followUp.nextQuestion).toBeTruthy();
    expect(followUp.nextTopic).toBeTruthy();
  });
});
