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

  @Post('analyze-gaps')
  analyzeGaps(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AnalyzeGapsDto,
  ) {
    return this.profileService.analyzeGaps(user.userId, dto);
  }

  @Put()
  saveProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SaveProfileDto,
  ) {
    return this.profileService.saveProfileAndGenerateSeries(user.userId, dto);
  }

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
