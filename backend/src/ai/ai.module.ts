import { Module } from '@nestjs/common';
import { AiService } from './ai.service.js';
import { TtsService } from './tts.service.js';
import { AiController } from './ai.controller.js';

@Module({
  controllers: [AiController],
  providers: [AiService, TtsService],
  exports: [AiService, TtsService],
})
export class AiModule {}
