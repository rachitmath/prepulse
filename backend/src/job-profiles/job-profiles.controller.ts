import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { JobProfilesService } from './job-profiles.service.js';
import { CreateJobProfileDto } from './dto/create-job-profile.dto.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';

@Controller('job-profiles')
export class JobProfilesController {
  constructor(private readonly jobProfilesService: JobProfilesService) {}

  @Get()
  findAll() {
    return this.jobProfilesService.findAll();
  }

  @UseGuards(JwtAuthGuard)
  @Post()
  create(@Body() dto: CreateJobProfileDto) {
    return this.jobProfilesService.create(dto);
  }
}
