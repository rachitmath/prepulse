import { Logger, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import pg from 'pg';
import { createObserveModule } from '@nestjs/observe';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { User } from './entities/user.entity.js';
import { Resume } from './entities/resume.entity.js';
import { JobProfile } from './entities/job-profile.entity.js';
import { InterviewSession } from './entities/interview-session.entity.js';
import { InterviewMessage } from './entities/interview-message.entity.js';
import { PrepSeries } from './entities/prep-series.entity.js';
import { PrepRound } from './entities/prep-round.entity.js';
import { AiModule } from './ai/ai.module.js';
import { AuthModule } from './auth/auth.module.js';
import { JobProfilesModule } from './job-profiles/job-profiles.module.js';
import { ResumesModule } from './resumes/resumes.module.js';
import { InterviewsModule } from './interviews/interviews.module.js';
import { ProfileModule } from './profile/profile.module.js';
import { CommonModule } from './common/common.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../.env', '.env'],
    }),
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'backend',
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 60,
      },
    ]),
    CommonModule,
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: async (config: ConfigService) => {
        const databaseUrl = config.get<string>('DATABASE_URL')?.trim();
        const synchronize =
          config.get<string>('TYPEORM_SYNCHRONIZE')?.trim() !== 'false';
        const sslEnv = config.get<string>('DATABASE_SSL')?.trim().toLowerCase();
        const useSsl =
          sslEnv === 'true' ||
          (sslEnv !== 'false' &&
            Boolean(databaseUrl && databaseUrl.includes('sslmode=require')));

        if (databaseUrl) {
          return {
            type: 'postgres',
            url: databaseUrl,
            ssl: useSsl ? { rejectUnauthorized: false } : false,
            entities: [
              User,
              Resume,
              JobProfile,
              InterviewSession,
              InterviewMessage,
              PrepSeries,
              PrepRound,
            ],
            synchronize,
          };
        }

        const host = config.get<string>('POSTGRES_HOST') || 'localhost';
        const port = Number(config.get<string>('POSTGRES_PORT') || 5432);
        const username = config.get<string>('POSTGRES_USER') || 'postgres';
        const password = config.get<string>('POSTGRES_PASSWORD') || 'postgres';
        const database = config.get<string>('POSTGRES_DB') || 'interview_prep';

        await ensureDatabaseExists({ host, port, username, password, database });

        return {
          type: 'postgres',
          host,
          port,
          username,
          password,
          database,
          ssl: useSsl ? { rejectUnauthorized: false } : false,
          entities: [
            User,
            Resume,
            JobProfile,
            InterviewSession,
            InterviewMessage,
            PrepSeries,
            PrepRound,
          ],
          synchronize,
        };
      },
    }),
    AiModule,
    AuthModule,
    JobProfilesModule,
    ResumesModule,
    InterviewsModule,
    ProfileModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}

async function ensureDatabaseExists(opts: {
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
}) {
  if (!/^[a-zA-Z0-9_]+$/.test(opts.database)) {
    return;
  }

  const logger = new Logger('DatabaseInit');
  const client = new pg.Client({
    host: opts.host,
    port: opts.port,
    user: opts.username,
    password: opts.password,
    database: 'postgres',
  });

  try {
    await client.connect();
    const res = await client.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [opts.database],
    );
    if (res.rowCount === 0) {
      await client.query(`CREATE DATABASE "${opts.database}"`);
      logger.log(`Created PostgreSQL database "${opts.database}"`);
    }
  } catch (err) {
    logger.warn(
      `Could not verify/create database "${opts.database}": ${String(err)}`,
    );
  } finally {
    await client.end().catch(() => {});
  }
}
