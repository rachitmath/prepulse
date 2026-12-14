import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

export type NeuralVoiceOption =
  | 'en-US-AvaNeural'
  | 'en-US-AndrewNeural'
  | 'en-US-EmmaNeural'
  | 'en-GB-SoniaNeural';

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

@Injectable({ providedIn: 'root' })
export class SpeechService {
  private readonly http = inject(HttpClient);

  readonly isSpeaking = signal(false);
  readonly isListening = signal(false);
  readonly ttsMuted = signal(false);
  readonly voiceName = signal<NeuralVoiceOption>('en-US-AvaNeural');
  readonly audioMode = signal<'neural' | 'browser'>('neural');
  readonly interimTranscript = signal('');
  readonly recognizedFinalText = signal('');
  readonly lastSpeechActivityAt = signal<number>(0);

  readonly combinedTranscript = computed(() => {
    const fin = this.recognizedFinalText().trim();
    const inter = this.interimTranscript().trim();
    if (fin && inter) return `${fin} ${inter}`;
    return fin || inter;
  });

  readonly sttSupported = Boolean(
    (window as unknown as Record<string, unknown>)['SpeechRecognition'] ||
      (window as unknown as Record<string, unknown>)['webkitSpeechRecognition'],
  );

  readonly ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  private recognition: SpeechRecognitionInstance | null = null;
  private keepListening = false;
  private currentAudio: HTMLAudioElement | null = null;
  private currentAudioUrl: string | null = null;
  private speakGeneration = 0;

  async speak(text: string): Promise<void> {
    if (this.ttsMuted() || !text.trim()) {
      return;
    }

    // Pause mic while AI speaks so speaker audio is not transcribed as candidate speech.
    this.stopListening();
    this.stopSpeaking();

    const gen = ++this.speakGeneration;

    try {
      const blob = await firstValueFrom(
        this.http.post(
          '/api/ai/tts',
          { text, voice: this.voiceName() },
          { responseType: 'blob' },
        ),
      );

      if (gen !== this.speakGeneration || this.ttsMuted()) {
        return;
      }

      this.audioMode.set('neural');
      await this.playBlobAudio(blob, gen);
      return;
    } catch {
      if (gen !== this.speakGeneration || this.ttsMuted()) {
        return;
      }
      this.audioMode.set('browser');
      await this.speakWithBrowserFallback(text, gen);
    }
  }

  private playBlobAudio(blob: Blob, gen: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      this.currentAudio = audio;
      this.currentAudioUrl = url;

      const cleanup = () => {
        if (this.currentAudio === audio) {
          this.currentAudio = null;
        }
        if (this.currentAudioUrl === url) {
          URL.revokeObjectURL(url);
          this.currentAudioUrl = null;
        } else {
          URL.revokeObjectURL(url);
        }
        this.isSpeaking.set(false);
      };

      audio.onended = () => {
        cleanup();
        resolve();
      };
      audio.onerror = () => {
        cleanup();
        reject(new Error('Audio element playback failed'));
      };

      if (gen !== this.speakGeneration || this.ttsMuted()) {
        cleanup();
        resolve();
        return;
      }

      this.isSpeaking.set(true);
      audio.play().catch((err) => {
        cleanup();
        reject(err);
      });
    });
  }

  private speakWithBrowserFallback(text: string, gen: number): Promise<void> {
    if (!this.ttsSupported || gen !== this.speakGeneration || this.ttsMuted()) {
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.0;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find(
          (v) =>
            v.lang.startsWith('en') &&
            (v.name.includes('Natural') ||
              v.name.includes('Google') ||
              v.name.includes('Aria') ||
              v.name.includes('Samantha')),
        ) || voices.find((v) => v.lang.startsWith('en'));

      if (preferred) {
        utterance.voice = preferred;
      }

      utterance.onstart = () => this.isSpeaking.set(true);
      utterance.onend = () => {
        this.isSpeaking.set(false);
        resolve();
      };
      utterance.onerror = () => {
        this.isSpeaking.set(false);
        resolve();
      };

      window.speechSynthesis.speak(utterance);
    });
  }

  stopSpeaking() {
    this.speakGeneration++;
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.src = '';
      this.currentAudio = null;
    }
    if (this.currentAudioUrl) {
      URL.revokeObjectURL(this.currentAudioUrl);
      this.currentAudioUrl = null;
    }
    if (this.ttsSupported) {
      window.speechSynthesis.cancel();
    }
    this.isSpeaking.set(false);
  }

  toggleMute() {
    const next = !this.ttsMuted();
    this.ttsMuted.set(next);
    if (next) {
      this.stopSpeaking();
    }
  }

  startListening(existingText = '') {
    if (!this.sttSupported) {
      return;
    }

    this.stopListening();
    this.recognizedFinalText.set(existingText.trim());
    this.interimTranscript.set('');
    this.lastSpeechActivityAt.set(0);

    const Ctor =
      ((window as unknown as Record<string, unknown>)['SpeechRecognition'] as new () => SpeechRecognitionInstance) ||
      ((window as unknown as Record<string, unknown>)['webkitSpeechRecognition'] as new () => SpeechRecognitionInstance);

    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';

    rec.onresult = (event) => {
      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result[0]?.transcript || '';
        if (result.isFinal) {
          finalChunk += `${text.trim()} `;
        } else {
          interim += text;
        }
      }

      if (finalChunk.trim()) {
        const current = this.recognizedFinalText().trim();
        this.recognizedFinalText.set(
          current ? `${current} ${finalChunk.trim()}` : finalChunk.trim(),
        );
      }
      this.interimTranscript.set(interim);
      if (finalChunk.trim() || interim.trim()) {
        this.lastSpeechActivityAt.set(Date.now());
      }
    };

    rec.onerror = (event) => {
      if (event.error === 'no-speech' && this.keepListening) {
        return;
      }
      this.keepListening = false;
      this.isListening.set(false);
    };

    rec.onend = () => {
      if (this.keepListening) {
        try {
          rec.start();
          return;
        } catch {
          this.keepListening = false;
        }
      }
      this.isListening.set(false);
    };

    this.recognition = rec;
    this.keepListening = true;
    this.isListening.set(true);
    try {
      rec.start();
    } catch {
      this.keepListening = false;
      this.isListening.set(false);
    }
  }

  stopListening() {
    this.keepListening = false;
    this.isListening.set(false);
    this.interimTranscript.set('');
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // ignore stop errors when already closed
      }
      this.recognition = null;
    }
  }

  resetTranscript() {
    this.recognizedFinalText.set('');
    this.interimTranscript.set('');
    this.lastSpeechActivityAt.set(0);
  }
}
