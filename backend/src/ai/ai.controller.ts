import {
  Body,
  Controller,
  HttpCode,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { TtsService } from './tts.service.js';

export class SynthesizeTtsDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  text: string;

  @IsOptional()
  @IsString()
  voice?: string;
}

@UseGuards(JwtAuthGuard)
@Controller('ai')
export class AiController {
  constructor(private readonly ttsService: TtsService) {}

  @Throttle({ default: { limit: 25, ttl: 60000 } })
  @Post('tts')
  @HttpCode(200)
  async synthesize(@Body() dto: SynthesizeTtsDto, @Res() res: Response) {
    const mp3 = await this.ttsService.synthesizeMp3(dto.text, dto.voice);
    res.set({
      'Content-Type': 'audio/mpeg',
      'Content-Length': String(mp3.length),
      'Cache-Control': 'private, max-age=3600',
    });
    res.send(mp3);
  }
}
