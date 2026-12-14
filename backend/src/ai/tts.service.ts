import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const ALLOWED_VOICES = new Set([
  'en-US-AvaNeural',
  'en-US-AndrewNeural',
  'en-US-EmmaNeural',
  'en-US-BrianNeural',
  'en-GB-SoniaNeural',
]);

@Injectable()
export class TtsService {
  private readonly logger = new Logger(TtsService.name);
  private readonly cache = new Map<string, Buffer>();
  private readonly defaultVoice: string;
  private readonly elevenLabsKey: string;
  private readonly elevenLabsVoiceId: string;

  constructor(private readonly configService: ConfigService) {
    this.defaultVoice =
      this.configService.get<string>('TTS_VOICE')?.trim() || 'en-US-AvaNeural';
    this.elevenLabsKey =
      this.configService.get<string>('ELEVENLABS_API_KEY')?.trim() || '';
    this.elevenLabsVoiceId =
      this.configService.get<string>('ELEVENLABS_VOICE_ID')?.trim() ||
      '21m00Tcm4TlvDq8ikWAM';
  }

  async synthesizeMp3(rawText: string, requestedVoice?: string): Promise<Buffer> {
    const cleanText = this.normalizeForSpeech(rawText);
    const voice =
      requestedVoice && ALLOWED_VOICES.has(requestedVoice)
        ? requestedVoice
        : ALLOWED_VOICES.has(this.defaultVoice)
          ? this.defaultVoice
          : 'en-US-AvaNeural';

    const cacheKey = `${voice}::${cleanText}`;
    const cached = this.cache.get(cacheKey);
    if (cached) {
      return cached;
    }

    let audioBuffer: Buffer | null = null;

    if (this.elevenLabsKey) {
      audioBuffer = await this.tryElevenLabs(cleanText);
    }

    if (!audioBuffer) {
      audioBuffer = await this.synthesizeWithEdgeNeural(cleanText, voice);
    }

    if (this.cache.size >= 30) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) {
        this.cache.delete(oldestKey);
      }
    }
    this.cache.set(cacheKey, audioBuffer);
    return audioBuffer;
  }

  private async synthesizeWithEdgeNeural(
    text: string,
    voice: string,
  ): Promise<Buffer> {
    const tts = new MsEdgeTTS({ connectionTimeoutMs: 10000, synthesisTimeoutMs: 25000 });
    try {
      await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
      const { audioStream } = tts.toStream(text);
      const chunks: Buffer[] = [];
      for await (const chunk of audioStream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      const result = Buffer.concat(chunks);
      if (result.length === 0) {
        throw new Error('Neural TTS returned empty audio stream');
      }
      return result;
    } finally {
      tts.close();
    }
  }

  private async tryElevenLabs(text: string): Promise<Buffer | null> {
    try {
      const res = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${this.elevenLabsVoiceId}`,
        {
          method: 'POST',
          headers: {
            'xi-api-key': this.elevenLabsKey,
            'Content-Type': 'application/json',
            Accept: 'audio/mpeg',
          },
          body: JSON.stringify({
            text,
            model_id: 'eleven_flash_v2_5',
          }),
        },
      );
      if (!res.ok) {
        this.logger.warn(`ElevenLabs TTS returned ${res.status}, falling back to Edge Neural`);
        return null;
      }
      const arr = await res.arrayBuffer();
      return Buffer.from(arr);
    } catch (err) {
      this.logger.warn(`ElevenLabs TTS failed, falling back to Edge Neural: ${String(err)}`);
      return null;
    }
  }

  private normalizeForSpeech(text: string): string {
    return text
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[`*_#<>]/g, ' ')
      .replace(/\p{Cc}/gu, ' ')
      .replace(/&/g, '&amp;')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1500);
  }
}
