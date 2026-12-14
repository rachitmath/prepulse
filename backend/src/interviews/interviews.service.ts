import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InterviewSession } from '../entities/interview-session.entity.js';
import { InterviewMessage } from '../entities/interview-message.entity.js';
import { User } from '../entities/user.entity.js';
import { JobProfilesService } from '../job-profiles/job-profiles.service.js';
import { ResumesService } from '../resumes/resumes.service.js';
import { AiService } from '../ai/ai.service.js';
import {
  CreateInterviewDto,
  FinishInterviewDto,
  StartInterviewDto,
  SubmitAnswerDto,
} from './dto/interview.dto.js';

@Injectable()
export class InterviewsService {
  constructor(
    @InjectRepository(InterviewSession)
    private readonly sessionsRepo: Repository<InterviewSession>,
    @InjectRepository(InterviewMessage)
    private readonly messagesRepo: Repository<InterviewMessage>,
    @InjectRepository(User)
    private readonly usersRepo: Repository<User>,
    private readonly jobProfilesService: JobProfilesService,
    private readonly resumesService: ResumesService,
    private readonly aiService: AiService,
  ) {}

  async create(userId: string, dto: CreateInterviewDto) {
    const jobProfile = await this.jobProfilesService.findOne(dto.jobProfileId);
    let resumeId: string | null = null;
    if (dto.resumeId) {
      const resume = await this.resumesService.findOneForUser(dto.resumeId, userId);
      resumeId = resume.id;
    }

    const session = this.sessionsRepo.create({
      userId,
      jobProfileId: jobProfile.id,
      resumeId,
      status: 'created',
      aiProviderMode: this.aiService.getProviderMode(),
      totalQuestions: dto.totalQuestions ?? 5,
      currentQuestionIndex: 0,
    });
    const saved = await this.sessionsRepo.save(session);
    return this.findOne(saved.id, userId);
  }

  findAllForUser(userId: string) {
    return this.sessionsRepo.find({
      where: { userId },
      relations: { jobProfile: true, resume: true },
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: string, userId: string) {
    const session = await this.sessionsRepo.findOne({
      where: { id, userId },
      relations: { jobProfile: true, resume: true, messages: true },
      order: {
        messages: {
          turnIndex: 'ASC',
          createdAt: 'ASC',
        },
      },
    });
    if (!session) {
      throw new NotFoundException('Interview session not found');
    }
    return session;
  }

  async start(id: string, userId: string, dto: StartInterviewDto) {
    const session = await this.findOne(id, userId);
    if (session.status === 'completed') {
      throw new BadRequestException('This interview is already completed.');
    }

    if (session.messages && session.messages.length > 0) {
      await this.sessionsRepo.update(session.id, {
        cameraEnabled: dto.cameraEnabled ?? session.cameraEnabled,
        screenShareEnabled:
          dto.screenShareEnabled ?? session.screenShareEnabled,
      });
      const refreshed = await this.findOne(session.id, userId);
      const latestAi = [...refreshed.messages]
        .reverse()
        .find((m) => m.role === 'ai');
      return { session: refreshed, aiMessage: latestAi ?? null };
    }

    const user = await this.usersRepo.findOne({ where: { id: userId } });
    const opening = await this.aiService.generateOpeningQuestion({
      candidateName: user?.fullName || 'Candidate',
      jobProfile: session.jobProfile,
      resumeSummary: session.resume?.parsedSummary ?? null,
      resumeText: session.resume?.extractedText ?? null,
      totalQuestions: session.totalQuestions,
    });

    const cameraEnabled = Boolean(dto.cameraEnabled);
    const screenShareEnabled = Boolean(dto.screenShareEnabled);
    await this.sessionsRepo.update(session.id, {
      status: 'in_progress',
      startedAt: new Date(),
      currentQuestionIndex: 1,
      cameraEnabled,
      screenShareEnabled,
    });

    const aiMessage = this.messagesRepo.create({
      sessionId: session.id,
      role: 'ai',
      content: opening.question,
      questionTopic: opening.topic,
      turnIndex: 1,
      hadScreenContext: screenShareEnabled,
      hadVideoContext: cameraEnabled,
    });
    const savedAi = await this.messagesRepo.save(aiMessage);

    const updated = await this.findOne(session.id, userId);
    return { session: updated, aiMessage: savedAi };
  }

  async respond(id: string, userId: string, dto: SubmitAnswerDto) {
    const session = await this.findOne(id, userId);
    if (session.status !== 'in_progress') {
      throw new BadRequestException(
        'Interview must be in progress before submitting an answer.',
      );
    }

    const user = await this.usersRepo.findOne({ where: { id: userId } });
    const cameraEnabled = dto.cameraEnabled ?? session.cameraEnabled;
    const screenShareEnabled =
      dto.screenShareEnabled ?? session.screenShareEnabled;

    const currentTurn = Math.max(1, session.currentQuestionIndex);
    const evalResult = await this.aiService.evaluateAndGenerateNext({
      candidateName: user?.fullName || 'Candidate',
      jobProfile: session.jobProfile,
      resumeSummary: session.resume?.parsedSummary ?? null,
      history: session.messages,
      answer: dto.answer.trim(),
      questionNumber: currentTurn,
      totalQuestions: session.totalQuestions,
      screenSnapshotBase64: dto.screenSnapshotBase64,
      cameraEnabled,
      screenShareEnabled,
    });

    const nextTurnIndex = (session.messages?.length || 0) + 1;
    const candidateMessage = this.messagesRepo.create({
      sessionId: session.id,
      role: 'candidate',
      content: dto.answer.trim(),
      turnIndex: nextTurnIndex,
      hadScreenContext: Boolean(dto.screenSnapshotBase64 || screenShareEnabled),
      hadVideoContext: cameraEnabled,
      answerScore: evalResult.answerScore,
      evaluationNote: evalResult.evaluationNote,
    });
    await this.messagesRepo.save(candidateMessage);

    const nextDuration =
      typeof dto.durationSeconds === 'number'
        ? Math.max(session.durationSeconds, dto.durationSeconds)
        : session.durationSeconds;

    if (currentTurn < session.totalQuestions && evalResult.nextQuestion) {
      await this.sessionsRepo.update(session.id, {
        cameraEnabled,
        screenShareEnabled,
        durationSeconds: nextDuration,
        currentQuestionIndex: currentTurn + 1,
      });

      const aiMessage = this.messagesRepo.create({
        sessionId: session.id,
        role: 'ai',
        content: evalResult.nextQuestion,
        questionTopic: evalResult.nextTopic || 'Follow-up',
        turnIndex: nextTurnIndex + 1,
        hadScreenContext: Boolean(dto.screenSnapshotBase64 || screenShareEnabled),
        hadVideoContext: cameraEnabled,
      });
      const savedAi = await this.messagesRepo.save(aiMessage);

      const updated = await this.findOne(session.id, userId);
      return {
        finished: false,
        aiMessage: savedAi,
        candidateFeedback: {
          answerScore: evalResult.answerScore,
          evaluationNote: evalResult.evaluationNote,
        },
        session: updated,
      };
    }

    await this.sessionsRepo.update(session.id, {
      cameraEnabled,
      screenShareEnabled,
      durationSeconds: nextDuration,
    });
    const completed = await this.finish(session.id, userId, {
      durationSeconds: dto.durationSeconds,
    });

    return {
      finished: true,
      aiMessage: null,
      candidateFeedback: {
        answerScore: evalResult.answerScore,
        evaluationNote: evalResult.evaluationNote,
      },
      session: completed,
    };
  }

  async finish(id: string, userId: string, dto: FinishInterviewDto) {
    const session = await this.findOne(id, userId);
    if (session.status === 'completed' && session.overallScore != null) {
      return session;
    }

    const user = await this.usersRepo.findOne({ where: { id: userId } });
    const durationSeconds = Math.max(
      session.durationSeconds,
      dto.durationSeconds ?? 0,
      session.startedAt
        ? Math.floor((Date.now() - session.startedAt.getTime()) / 1000)
        : 0,
    );

    const report = await this.aiService.generateFinalReport({
      candidateName: user?.fullName || 'Candidate',
      jobProfile: session.jobProfile,
      resumeSummary: session.resume?.parsedSummary ?? null,
      history: session.messages || [],
      durationSeconds,
    });

    await this.sessionsRepo.update(session.id, {
      status: 'completed',
      completedAt: new Date(),
      durationSeconds,
      overallScore: report.overallScore,
      categoryScores: report.categoryScores,
      summaryFeedback: report.summaryFeedback,
      strengths: report.strengths,
      topicsToPrepare: report.topicsToPrepare,
    });

    return this.findOne(session.id, userId);
  }
}
