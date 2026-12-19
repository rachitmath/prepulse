import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/current-user.decorator.js';
import { ProfileService } from './profile.service.js';
import { AnalyzeGapsDto, SaveProfileDto } from './dto/profile.dto.js';

@UseGuards(JwtAuthGuard)
@Controller('profile')
export class ProfileController {
  constructor(private readonly profileService: ProfileService) {}

  @Get()
  getProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.profileService.getProfileAndSeries(user.userId);
  }

  @Get('quota')
  getQuota(@CurrentUser() user: AuthenticatedUser) {
    return this.profileService.getQuota(user.userId);
  }

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('analyze-gaps')
  analyzeGaps(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AnalyzeGapsDto,
  ) {
    return this.profileService.analyzeGaps(user.userId, dto);
  }

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Put()
  saveProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SaveProfileDto,
  ) {
    return this.profileService.saveProfileAndGenerateSeries(user.userId, dto);
  }

  @Throttle({ default: { limit: 8, ttl: 60000 } })
  @Post('series/regenerate')
  regenerateSeries(@CurrentUser() user: AuthenticatedUser) {
    return this.profileService.regenerateSeries(user.userId);
  }

  @Post('series/rounds/:roundId/start')
  startRound(
    @CurrentUser() user: AuthenticatedUser,
    @Param('roundId', ParseUUIDPipe) roundId: string,
  ) {
    return this.profileService.startRound(user.userId, roundId);
  }
}
