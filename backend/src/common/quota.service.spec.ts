import { HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Repository } from 'typeorm';
import { User } from '../entities/user.entity.js';
import { QuotaService } from './quota.service.js';

describe('QuotaService', () => {
  const todayUtc = new Date().toISOString().slice(0, 10);

  function createService(initialUser: Partial<User>) {
    const userState = {
      id: 'u1',
      dailyInterviewsUsed: 0,
      dailyAiTurnsUsed: 0,
      quotaResetDate: todayUtc,
      ...initialUser,
    } as User;

    const repo = {
      findOne: async () => Object.assign(new User(), userState),
      update: async (_id: string, patch: Partial<User>) => {
        Object.assign(userState, patch);
      },
    } as unknown as Repository<User>;

    const config = {
      get: (key: string) => {
        if (key === 'DAILY_INTERVIEW_LIMIT') return '2';
        if (key === 'DAILY_AI_TURN_LIMIT') return '5';
        return undefined;
      },
    } as unknown as ConfigService;

    return { service: new QuotaService(repo, config), userState };
  }

  it('resets counters automatically when quotaResetDate is from a previous day', async () => {
    const { service } = createService({
      dailyInterviewsUsed: 2,
      dailyAiTurnsUsed: 5,
      quotaResetDate: '2020-01-01',
    });

    const status = await service.getQuotaStatus('u1');
    expect(status.interviewsUsed).toBe(0);
    expect(status.interviewsRemaining).toBe(2);
    expect(status.aiTurnsUsed).toBe(0);
    expect(status.aiTurnsRemaining).toBe(5);
  });

  it('throws 429 Too Many Requests when daily interview quota is exceeded', async () => {
    const { service } = createService({
      dailyInterviewsUsed: 1,
      quotaResetDate: todayUtc,
    });

    const ok = await service.consumeInterviewQuota('u1');
    expect(ok.interviewsRemaining).toBe(0);

    await expect(service.consumeInterviewQuota('u1')).rejects.toMatchObject({
      status: HttpStatus.TOO_MANY_REQUESTS,
    } satisfies Partial<HttpException>);
  });
});
