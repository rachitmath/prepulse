import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../entities/user.entity.js';
import { PrepSeries } from '../entities/prep-series.entity.js';
import { PrepRound } from '../entities/prep-round.entity.js';
import { InterviewSession } from '../entities/interview-session.entity.js';
import { AuthService } from '../auth/auth.service.js';
import { JobProfilesService } from '../job-profiles/job-profiles.service.js';
import { ResumesService } from '../resumes/resumes.service.js';
import { AiService } from '../ai/ai.service.js';
import { QuotaService } from '../common/quota.service.js';
import { AnalyzeGapsDto, SaveProfileDto } from './dto/profile.dto.js';

@Injectable()
export class ProfileService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepo: Repository<User>,
    @InjectRepository(PrepSeries)
    private readonly seriesRepo: Repository<PrepSeries>,
    @InjectRepository(PrepRound)
    private readonly roundsRepo: Repository<PrepRound>,
    @InjectRepository(InterviewSession)
    private readonly sessionsRepo: Repository<InterviewSession>,
    private readonly authService: AuthService,
    private readonly jobProfilesService: JobProfilesService,
    private readonly resumesService: ResumesService,
    private readonly aiService: AiService,
    private readonly quotaService: QuotaService,
  ) {}

  async getProfileAndSeries(userId: string) {
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const activeSeries = await this.seriesRepo.findOne({
      where: { userId, isActive: true },
      relations: { jobProfile: true, resume: true, rounds: true },
      order: {
        createdAt: 'DESC',
        rounds: { roundNumber: 'ASC' },
      },
    });

    const primaryResume = user.primaryResumeId
      ? await this.resumesService.findOneForUser(user.primaryResumeId, userId).catch(() => null)
      : null;

    const quota = await this.quotaService.getQuotaStatus(userId);

    return {
      user: this.authService.sanitizeUser(user),
      primaryResume,
      activeSeries: activeSeries ?? null,
      quota,
    };
  }

  getQuota(userId: string) {
    return this.quotaService.getQuotaStatus(userId);
  }

  async analyzeGaps(userId: string, dto: AnalyzeGapsDto) {
    await this.quotaService.consumeAiTurnQuota(userId);
    const targetJobProfile = await this.jobProfilesService.findOne(dto.targetJobProfileId);
    const resume = dto.resumeId
      ? await this.resumesService.findOneForUser(dto.resumeId, userId)
      : null;

    return this.aiService.analyzeSkillGaps({
      currentRole: dto.currentRole.trim(),
      targetJobProfile,
      experienceYears: dto.experienceYears,
      resumeSummary: resume?.parsedSummary ?? null,
      resumeText: resume?.extractedText ?? null,
    });
  }

  async saveProfileAndGenerateSeries(userId: string, dto: SaveProfileDto) {
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const targetJobProfile = await this.jobProfilesService.findOne(dto.targetJobProfileId);
    const resume = dto.primaryResumeId
      ? await this.resumesService.findOneForUser(dto.primaryResumeId, userId)
      : null;

    const cleanAreas = Array.from(
      new Set(dto.focusImprovementAreas.map((a) => a.trim()).filter(Boolean)),
    );
    if (!cleanAreas.length) {
      throw new BadRequestException('Select at least one area to improve.');
    }

    const preferredDifficulty = dto.preferredDifficulty ?? 'Intermediate';
    const transferableSkills = dto.transferableSkills?.length
      ? dto.transferableSkills
      : resume?.parsedSummary?.skills?.slice(0, 5) || [dto.currentRole.trim()];

    await this.usersRepo.update(userId, {
      fullName: dto.fullName?.trim() || user.fullName,
      currentRole: dto.currentRole.trim(),
      targetRole: targetJobProfile.title,
      targetJobProfileId: targetJobProfile.id,
      experienceYears: dto.experienceYears ?? user.experienceYears ?? 0,
      preferredDifficulty,
      primaryResumeId: resume?.id ?? null,
      focusImprovementAreas: cleanAreas,
      transferableSkills,
      skillGapSummary: dto.skillGapSummary?.trim() || user.skillGapSummary || null,
      profileCompleted: true,
    });

    await this.createActiveSeriesForUser({
      userId,
      candidateName: dto.fullName?.trim() || user.fullName,
      currentRole: dto.currentRole.trim(),
      targetJobProfile,
      experienceYears: dto.experienceYears ?? user.experienceYears ?? 0,
      preferredDifficulty,
      focusImprovementAreas: cleanAreas,
      transferableSkills,
      resume,
    });

    return this.getProfileAndSeries(userId);
  }

  async regenerateSeries(userId: string) {
    await this.quotaService.consumeAiTurnQuota(userId);
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user || !user.targetJobProfileId) {
      throw new BadRequestException('Complete your career profile first.');
    }

    const targetJobProfile = await this.jobProfilesService.findOne(user.targetJobProfileId);
    const resume = user.primaryResumeId
      ? await this.resumesService.findOneForUser(user.primaryResumeId, userId).catch(() => null)
      : null;

    await this.createActiveSeriesForUser({
      userId,
      candidateName: user.fullName,
      currentRole: user.currentRole || 'Candidate',
      targetJobProfile,
      experienceYears: user.experienceYears ?? 0,
      preferredDifficulty: user.preferredDifficulty || 'Intermediate',
      focusImprovementAreas: user.focusImprovementAreas || [],
      transferableSkills: user.transferableSkills || [],
      resume,
    });

    return this.getProfileAndSeries(userId);
  }

  async startRound(userId: string, roundId: string) {
    const round = await this.roundsRepo.findOne({
      where: { id: roundId },
      relations: { series: true },
    });
    if (!round || round.series.userId !== userId) {
      throw new NotFoundException('Prep round not found');
    }

    if (round.interviewSessionId && round.status !== 'completed') {
      const existing = await this.sessionsRepo.findOne({
        where: { id: round.interviewSessionId, userId },
        relations: { jobProfile: true, resume: true, messages: true },
      });
      if (existing && existing.status !== 'completed') {
        return { session: existing, round };
      }
    }

    await this.quotaService.consumeInterviewQuota(userId);

    const session = this.sessionsRepo.create({
      userId,
      jobProfileId: round.series.jobProfileId,
      resumeId: round.series.resumeId ?? null,
      status: 'created',
      aiProviderMode: this.aiService.getProviderMode(),
      startingDifficulty: round.recommendedDifficulty,
      currentDifficulty: round.recommendedDifficulty,
      interviewType: round.roundType || 'mixed',
      totalQuestions: round.questionCount,
      currentQuestionIndex: 0,
      prepRoundId: round.id,
      customFocusTopics: round.focusTopics,
    });
    const savedSession = await this.sessionsRepo.save(session);

    await this.roundsRepo.update(round.id, {
      status: 'in_progress',
      interviewSessionId: savedSession.id,
    });

    const fullSession = await this.sessionsRepo.findOne({
      where: { id: savedSession.id, userId },
      relations: { jobProfile: true, resume: true, messages: true },
    });
    const updatedRound = await this.roundsRepo.findOne({ where: { id: round.id } });

    return { session: fullSession, round: updatedRound };
  }

  private async createActiveSeriesForUser(params: {
    userId: string;
    candidateName: string;
    currentRole: string;
    targetJobProfile: Awaited<ReturnType<JobProfilesService['findOne']>>;
    experienceYears: number;
    preferredDifficulty: 'Beginner' | 'Intermediate' | 'Professional';
    focusImprovementAreas: string[];
    transferableSkills: string[];
    resume: Awaited<ReturnType<ResumesService['findOneForUser']>> | null;
  }) {
    await this.seriesRepo.update(
      { userId: params.userId, isActive: true },
      { isActive: false },
    );

    const plan = await this.aiService.generatePrepSeriesPlan({
      candidateName: params.candidateName,
      currentRole: params.currentRole,
      targetJobProfile: params.targetJobProfile,
      experienceYears: params.experienceYears,
      preferredDifficulty: params.preferredDifficulty,
      focusImprovementAreas: params.focusImprovementAreas,
      transferableSkills: params.transferableSkills,
      resumeSummary: params.resume?.parsedSummary ?? null,
    });

    const series = this.seriesRepo.create({
      userId: params.userId,
      jobProfileId: params.targetJobProfile.id,
      resumeId: params.resume?.id ?? null,
      title: plan.title,
      summary: plan.summary,
      focusAreas: params.focusImprovementAreas,
      isActive: true,
    });
    const savedSeries = await this.seriesRepo.save(series);

    const rounds = plan.rounds.map((r) =>
      this.roundsRepo.create({
        seriesId: savedSeries.id,
        roundNumber: r.roundNumber,
        title: r.title,
        description: r.description,
        focusTopics: r.focusTopics,
        recommendedDifficulty: r.recommendedDifficulty,
        roundType: r.roundType || 'mixed',
        questionCount: r.questionCount,
        status: 'pending',
      }),
    );
    await this.roundsRepo.save(rounds);
  }
}
