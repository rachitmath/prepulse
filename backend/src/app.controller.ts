import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service.js';
import { AiService } from './ai/ai.service.js';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly aiService: AiService,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health')
  health() {
    return {
      status: 'ok',
      database: 'postgresql',
      aiMode: this.aiService.getProviderMode(),
      timestamp: new Date().toISOString(),
    };
  }
}
