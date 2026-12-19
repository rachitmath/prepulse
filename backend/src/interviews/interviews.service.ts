import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  InterviewSession,
  type StartingDifficultyLevel,
  type StudyTopic,
} from '../entities/interview-session.entity.js';
import { InterviewMessage } from '../entities/interview-message.entity.js';
import { User } from '../entities/user.entity.js';
import { PrepRound } from '../entities/prep-round.entity.js';
import { JobProfilesService } from '../job-profiles/job-profiles.service.js';
import { ResumesService } from '../resumes/resumes.service.js';
import { AiService } from '../ai/ai.service.js';
import { QuotaService } from '../common/quota.service.js';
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
    @InjectRepository(PrepRound)
    private readonly roundsRepo: Repository<PrepRound>,
    private readonly jobProfilesService: JobProfilesService,
    private readonly resumesService: ResumesService,
    private readonly aiService: AiService,
    private readonly quotaService: QuotaService,
  ) {}

  async create(userId: string, dto: CreateInterviewDto) {
    await this.quotaService.consumeInterviewQuota(userId);
    const jobProfile = await this.jobProfilesService.findOne(dto.jobProfileId);
    let resumeId: string | null = null;
    if (dto.resumeId) {
      const resume = await this.resumesService.findOneForUser(dto.resumeId, userId);
      resumeId = resume.id;
    }

    const startingDifficulty = dto.startingDifficulty ?? 'Intermediate';
    const inferredType =
      dto.interviewType ??
      (jobProfile.category?.trim().toLowerCase() === 'behavioral'
        ? 'behavioral'
        : 'mixed');
    const session = this.sessionsRepo.create({
      userId,
      jobProfileId: jobProfile.id,
      resumeId,
      status: 'created',
      aiProviderMode: this.aiService.getProviderMode(),
      startingDifficulty,
      currentDifficulty: startingDifficulty,
      interviewType: inferredType,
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

    await this.quotaService.consumeAiTurnQuota(userId);
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    const recent = await this.getRecentAiHistory(userId, session.jobProfileId);
    const opening = await this.aiService.generateOpeningQuestion({
      candidateName: user?.fullName || 'Candidate',
      targetRole: user?.targetRole ?? null,
      jobProfile: session.jobProfile,
      resumeSummary: session.resume?.parsedSummary ?? null,
      resumeText: session.resume?.extractedText ?? null,
      totalQuestions: session.totalQuestions,
      startingDifficulty: session.startingDifficulty,
      interviewType: session.interviewType,
      customFocusTopics: session.customFocusTopics ?? null,
      previousQuestions: recent.questions,
      previousTopics: recent.openingTopics,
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
      questionDifficulty: opening.difficulty,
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

    await this.quotaService.consumeAiTurnQuota(userId);
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    const cameraEnabled = dto.cameraEnabled ?? session.cameraEnabled;
    const screenShareEnabled =
      dto.screenShareEnabled ?? session.screenShareEnabled;

    const currentTurn = Math.max(1, session.currentQuestionIndex);
    const recent = await this.getRecentAiHistory(userId, session.jobProfileId);
    const evalResult = await this.aiService.evaluateAndGenerateNext({
      candidateName: user?.fullName || 'Candidate',
      targetRole: user?.targetRole ?? null,
      jobProfile: session.jobProfile,
      resumeSummary: session.resume?.parsedSummary ?? null,
      resumeText: session.resume?.extractedText ?? null,
      history: session.messages,
      answer: dto.answer.trim(),
      questionNumber: currentTurn,
      totalQuestions: session.totalQuestions,
      currentDifficulty: session.currentDifficulty,
      interviewType: session.interviewType,
      customFocusTopics: session.customFocusTopics ?? null,
      deliveryMetrics: dto.deliveryMetrics,
      screenSnapshotBase64: dto.screenSnapshotBase64,
      cameraEnabled,
      screenShareEnabled,
      previousQuestions: recent.questions,
    });

    const nextTurnIndex = (session.messages?.length || 0) + 1;
    const deliveryMetrics = dto.deliveryMetrics
      ? {
          wpm: Math.round(dto.deliveryMetrics.wpm ?? 0),
          energyScore: Math.round(dto.deliveryMetrics.energyScore ?? 0),
          fluencyScore: Math.round(dto.deliveryMetrics.fluencyScore ?? 0),
          hedgingCount: Math.round(dto.deliveryMetrics.hedgingCount ?? 0),
          acousticConfidence: Math.round(
            dto.deliveryMetrics.acousticConfidence ?? evalResult.confidenceScore,
          ),
        }
      : null;

    const candidateMessage = this.messagesRepo.create({
      sessionId: session.id,
      role: 'candidate',
      content: dto.answer.trim(),
      turnIndex: nextTurnIndex,
      hadScreenContext: Boolean(dto.screenSnapshotBase64 || screenShareEnabled),
      hadVideoContext: cameraEnabled,
      answerScore: evalResult.answerScore,
      confidenceScore: evalResult.confidenceScore,
      questionDifficulty: session.currentDifficulty,
      deliveryMetrics,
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
        currentDifficulty: evalResult.nextDifficulty,
      });

      const aiMessage = this.messagesRepo.create({
        sessionId: session.id,
        role: 'ai',
        content: evalResult.nextQuestion,
        questionTopic: evalResult.nextTopic || 'Follow-up',
        questionDifficulty: evalResult.nextDifficulty,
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
          confidenceScore: evalResult.confidenceScore,
          evaluationNote: evalResult.evaluationNote,
          difficultyDirection: evalResult.difficultyDirection,
          nextDifficulty: evalResult.nextDifficulty,
        },
        session: updated,
      };
    }

    await this.sessionsRepo.update(session.id, {
      cameraEnabled,
      screenShareEnabled,
      durationSeconds: nextDuration,
      currentDifficulty: evalResult.nextDifficulty,
    });
    const completed = await this.finish(session.id, userId, {
      durationSeconds: dto.durationSeconds,
    });

    return {
      finished: true,
      aiMessage: null,
      candidateFeedback: {
        answerScore: evalResult.answerScore,
        confidenceScore: evalResult.confidenceScore,
        evaluationNote: evalResult.evaluationNote,
        difficultyDirection: evalResult.difficultyDirection,
        nextDifficulty: evalResult.nextDifficulty,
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
      targetRole: user?.targetRole ?? null,
      jobProfile: session.jobProfile,
      resumeSummary: session.resume?.parsedSummary ?? null,
      resumeText: session.resume?.extractedText ?? null,
      startingDifficulty: session.startingDifficulty,
      currentDifficulty: session.currentDifficulty,
      interviewType: session.interviewType,
      history: session.messages || [],
      durationSeconds,
    });

    const candidateScores = (session.messages || [])
      .filter((m) => m.role === 'candidate' && typeof m.confidenceScore === 'number')
      .map((m) => m.confidenceScore as number);
    const averageConfidence = candidateScores.length
      ? Math.round(
          candidateScores.reduce((sum, v) => sum + v, 0) / candidateScores.length,
        )
      : null;

    await this.sessionsRepo.update(session.id, {
      status: 'completed',
      completedAt: new Date(),
      durationSeconds,
      averageConfidence,
      overallScore: report.overallScore,
      categoryScores: report.categoryScores,
      summaryFeedback: report.summaryFeedback,
      strengths: report.strengths,
      topicsToPrepare: report.topicsToPrepare,
    });

    if (session.prepRoundId) {
      await this.roundsRepo.update(session.prepRoundId, {
        status: 'completed',
        score: report.overallScore,
      });
      await this.adaptNextRound(
        session.prepRoundId,
        report.overallScore,
        report.topicsToPrepare,
        session.messages || [],
      );
    }

    return this.findOne(session.id, userId);
  }

  private async adaptNextRound(
    completedRoundId: string,
    overallScore: number,
    topicsToPrepare: StudyTopic[],
    messages: InterviewMessage[],
  ) {
    const completedRound = await this.roundsRepo.findOne({
      where: { id: completedRoundId },
    });
    if (!completedRound) return;

    const nextRound = await this.roundsRepo.findOne({
      where: {
        seriesId: completedRound.seriesId,
        roundNumber: completedRound.roundNumber + 1,
        status: 'pending',
      },
    });
    if (!nextRound) return;

    const lowTurnTopics = messages
      .filter((m) => m.role === 'ai' && m.questionTopic)
      .filter((aiMsg) => {
        const nextCandidate = messages.find(
          (c) => c.role === 'candidate' && c.turnIndex === aiMsg.turnIndex + 1,
        );
        return nextCandidate && (nextCandidate.answerScore ?? 100) < 72;
      })
      .map((m) => m.questionTopic as string);

    const priorityWeakTopics = topicsToPrepare
      .filter((t) => t.priority === 'high' || t.priority === 'medium')
      .map((t) => t.topic);

    const weakTopics = Array.from(
      new Set([...priorityWeakTopics, ...lowTurnTopics]),
    ).slice(0, 2);

    const mergedTopics =
      completedRound.roundType === 'behavioral' && nextRound.roundType !== 'behavioral'
        ? Array.from(
            new Set([...(nextRound.focusTopics || []), ...weakTopics.slice(0, 1)]),
          ).slice(0, 4)
        : Array.from(
            new Set([...weakTopics, ...(nextRound.focusTopics || [])]),
          ).slice(0, 4);

    const levels: StartingDifficultyLevel[] = [
      'Beginner',
      'Intermediate',
      'Professional',
    ];
    const curIdx = Math.max(0, levels.indexOf(nextRound.recommendedDifficulty));
    let nextDiff = nextRound.recommendedDifficulty;
    if (overallScore >= 82 && curIdx < levels.length - 1) {
      nextDiff = levels[curIdx + 1];
    } else if (overallScore < 58 && curIdx > 0) {
      nextDiff = levels[curIdx - 1];
    }

    const reasonParts: string[] = [];
    if (weakTopics.length) {
      reasonParts.push(`Prioritized ${weakTopics.join(' & ')}`);
    }
    if (nextDiff !== nextRound.recommendedDifficulty) {
      reasonParts.push(`adjusted level to ${nextDiff}`);
    }
    const adaptationReason = reasonParts.length
      ? `${reasonParts.join(' and ')} after Round ${completedRound.roundNumber} (${overallScore}/100).`
      : `Calibrated from Round ${completedRound.roundNumber} (${overallScore}/100).`;

    await this.roundsRepo.update(nextRound.id, {
      focusTopics: mergedTopics,
      recommendedDifficulty: nextDiff,
      adaptedFromRound: completedRound.roundNumber,
      adaptationReason,
    });
  }

  private async getRecentAiHistory(userId: string, jobProfileId: string) {
    const pastSessions = await this.sessionsRepo.find({
      where: { userId, jobProfileId },
      relations: { messages: true },
      order: { createdAt: 'DESC' },
      take: 4,
    });

    const questions: string[] = [];
    const openingTopics: string[] = [];

    for (const s of pastSessions) {
      const aiMsgs = (s.messages || [])
        .filter((m) => m.role === 'ai')
        .sort((a, b) => a.turnIndex - b.turnIndex);

      if (aiMsgs[0]?.questionTopic) {
        openingTopics.push(aiMsgs[0].questionTopic);
      }
      for (const m of aiMsgs) {
        questions.push(m.content);
      }
    }

    return {
      questions: questions.slice(0, 14),
      openingTopics,
    };
  }
}
