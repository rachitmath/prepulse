import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InterviewSession } from '../entities/interview-session.entity.js';
import { InterviewMessage } from '../entities/interview-message.entity.js';
import { User } from '../entities/user.entity.js';
import { PrepRound } from '../entities/prep-round.entity.js';
import { JobProfilesModule } from '../job-profiles/job-profiles.module.js';
import { ResumesModule } from '../resumes/resumes.module.js';
import { AiModule } from '../ai/ai.module.js';
import { InterviewsController } from './interviews.controller.js';
import { InterviewsService } from './interviews.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([InterviewSession, InterviewMessage, User, PrepRound]),
    JobProfilesModule,
    ResumesModule,
    AiModule,
  ],
  controllers: [InterviewsController],
  providers: [InterviewsService],
  exports: [InterviewsService],
})
export class InterviewsModule {}
