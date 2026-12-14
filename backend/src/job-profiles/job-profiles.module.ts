import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JobProfile } from '../entities/job-profile.entity.js';
import { JobProfilesController } from './job-profiles.controller.js';
import { JobProfilesService } from './job-profiles.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([JobProfile])],
  controllers: [JobProfilesController],
  providers: [JobProfilesService],
  exports: [JobProfilesService],
})
export class JobProfilesModule {}
