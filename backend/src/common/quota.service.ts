import {
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../entities/user.entity.js';

export interface QuotaStatus {
  interviewsUsed: number;
  interviewsLimit: number;
  interviewsRemaining: number;
  aiTurnsUsed: number;
  aiTurnsLimit: number;
  aiTurnsRemaining: number;
  resetsOnUtc: string;
}

@Injectable()
export class QuotaService {
  private readonly interviewsLimit: number;
  private readonly aiTurnsLimit: number;

  constructor(
    @InjectRepository(User)
    private readonly usersRepo: Repository<User>,
    configService: ConfigService,
  ) {
    this.interviewsLimit = Math.max(
      1,
      Number(configService.get<string>('DAILY_INTERVIEW_LIMIT') || 5),
    );
    this.aiTurnsLimit = Math.max(
      5,
      Number(configService.get<string>('DAILY_AI_TURN_LIMIT') || 40),
    );
  }

  async getQuotaStatus(userId: string): Promise<QuotaStatus> {
    const user = await this.loadAndResetIfNewDay(userId);
    return this.buildStatus(user);
  }

  async consumeInterviewQuota(userId: string): Promise<QuotaStatus> {
    const user = await this.loadAndResetIfNewDay(userId);
    if (user.dailyInterviewsUsed >= this.interviewsLimit) {
      throw new HttpException(
        `Daily interview limit reached (${this.interviewsLimit}/${this.interviewsLimit} interviews today). Your quota resets tomorrow at 00:00 UTC.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const nextCount = user.dailyInterviewsUsed + 1;
    await this.usersRepo.update(user.id, { dailyInterviewsUsed: nextCount });
    user.dailyInterviewsUsed = nextCount;
    return this.buildStatus(user);
  }

  async consumeAiTurnQuota(userId: string): Promise<QuotaStatus> {
    const user = await this.loadAndResetIfNewDay(userId);
    if (user.dailyAiTurnsUsed >= this.aiTurnsLimit) {
      throw new HttpException(
        `Daily AI interaction limit reached (${this.aiTurnsLimit}/${this.aiTurnsLimit} AI turns today). Your quota resets tomorrow at 00:00 UTC.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const nextCount = user.dailyAiTurnsUsed + 1;
    await this.usersRepo.update(user.id, { dailyAiTurnsUsed: nextCount });
    user.dailyAiTurnsUsed = nextCount;
    return this.buildStatus(user);
  }

  private async loadAndResetIfNewDay(userId: string): Promise<User> {
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const todayUtc = this.getTodayUtc();
    if (user.quotaResetDate !== todayUtc) {
      await this.usersRepo.update(user.id, {
        dailyInterviewsUsed: 0,
        dailyAiTurnsUsed: 0,
        quotaResetDate: todayUtc,
      });
      user.dailyInterviewsUsed = 0;
      user.dailyAiTurnsUsed = 0;
      user.quotaResetDate = todayUtc;
    }

    return user;
  }

  private buildStatus(user: User): QuotaStatus {
    const tomorrow = new Date();
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    tomorrow.setUTCHours(0, 0, 0, 0);

    return {
      interviewsUsed: user.dailyInterviewsUsed,
      interviewsLimit: this.interviewsLimit,
      interviewsRemaining: Math.max(
        0,
        this.interviewsLimit - user.dailyInterviewsUsed,
      ),
      aiTurnsUsed: user.dailyAiTurnsUsed,
      aiTurnsLimit: this.aiTurnsLimit,
      aiTurnsRemaining: Math.max(0, this.aiTurnsLimit - user.dailyAiTurnsUsed),
      resetsOnUtc: tomorrow.toISOString(),
    };
  }

  private getTodayUtc(): string {
    return new Date().toISOString().slice(0, 10);
  }
}
