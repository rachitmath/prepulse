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
      totalQuestions: 5,
    });

    expect(opening.question).toContain('Alex');
    expect(opening.topic).toBeTruthy();

    const evalRes = await service.evaluateAndGenerateNext({
      candidateName: 'Alex Mercer',
      jobProfile: sampleProfile,
      history: [],
      answer:
        'I designed a modular NestJS API backed by PostgreSQL with indexed queries and Redis caching to cut API latency by 45%.',
      questionNumber: 1,
      totalQuestions: 5,
      cameraEnabled: true,
      screenShareEnabled: true,
    });

    expect(evalRes.answerScore).toBeGreaterThanOrEqual(50);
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
});
