import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/current-user.decorator.js';
import { InterviewsService } from './interviews.service.js';
import {
  CreateInterviewDto,
  FinishInterviewDto,
  StartInterviewDto,
  SubmitAnswerDto,
} from './dto/interview.dto.js';

@UseGuards(JwtAuthGuard)
@Controller('interviews')
export class InterviewsController {
  constructor(private readonly interviewsService: InterviewsService) {}

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateInterviewDto,
  ) {
    return this.interviewsService.create(user.userId, dto);
  }

  @Get()
  findAll(@CurrentUser() user: AuthenticatedUser) {
    return this.interviewsService.findAllForUser(user.userId);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.interviewsService.findOne(id, user.userId);
  }

  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post(':id/start')
  start(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StartInterviewDto,
  ) {
    return this.interviewsService.start(id, user.userId, dto);
  }

  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post(':id/respond')
  respond(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitAnswerDto,
  ) {
    return this.interviewsService.respond(id, user.userId, dto);
  }

  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post(':id/finish')
  finish(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FinishInterviewDto,
  ) {
    return this.interviewsService.finish(id, user.userId, dto);
  }
}
