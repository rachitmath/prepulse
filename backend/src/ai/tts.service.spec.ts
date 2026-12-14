import { ConfigService } from '@nestjs/config';
import { TtsService } from './tts.service.js';

describe('TtsService', () => {
  it('normalizes markdown symbols out of speech text', () => {
    const mockConfig = { get: () => '' } as unknown as ConfigService;
    const service = new TtsService(mockConfig) as unknown as {
      normalizeForSpeech: (text: string) => string;
    };

    const cleaned = service.normalizeForSpeech(
      'Walk me through **Angular Signals** and `PostgreSQL` ```const x = 1;``` indexing.',
    );
    expect(cleaned).toBe('Walk me through Angular Signals and PostgreSQL indexing.');
  });
});
