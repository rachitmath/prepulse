import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../entities/user.entity.js';
import { PrepSeries } from '../entities/prep-series.entity.js';
import { PrepRound } from '../entities/prep-round.entity.js';
import { InterviewSession } from '../entities/interview-session.entity.js';
import { AuthModule } from '../auth/auth.module.js';
import { JobProfilesModule } from '../job-profiles/job-profiles.module.js';
import { ResumesModule } from '../resumes/resumes.module.js';
import { AiModule } from '../ai/ai.module.js';
import { ProfileController } from './profile.controller.js';
import { ProfileService } from './profile.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, PrepSeries, PrepRound, InterviewSession]),
    AuthModule,
    JobProfilesModule,
    ResumesModule,
    AiModule,
  ],
  controllers: [ProfileController],
  providers: [ProfileService],
  exports: [ProfileService],
})
export class ProfileModule {}
