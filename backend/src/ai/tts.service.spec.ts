import { ConfigService } from '@nestjs/config';
import { TtsService } from './tts.service.js';

describe('TtsService', () => {
  it('normalizes markdown and XML-escapes ampersands for SSML speech text', () => {
    const mockConfig = { get: () => '' } as unknown as ConfigService;
    const service = new TtsService(mockConfig) as unknown as {
      normalizeForSpeech: (text: string) => string;
    };

    const cleaned = service.normalizeForSpeech(
      'Walk me through **Angular & RxJS** and `FP&A <10>` ```const x = 1;``` indexing.',
    );
    expect(cleaned).toBe('Walk me through Angular &amp; RxJS and FP&amp;A 10 indexing.');
  });
});
