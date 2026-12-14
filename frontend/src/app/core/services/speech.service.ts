import { Injectable, computed, signal } from '@angular/core';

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
  readonly isSpeaking = signal(false);
  readonly isListening = signal(false);
  readonly ttsMuted = signal(false);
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

  speak(text: string): Promise<void> {
    if (!this.ttsSupported || this.ttsMuted() || !text.trim()) {
      return Promise.resolve();
    }

    // Pause mic while AI speaks so speaker audio is not transcribed as candidate speech.
    this.stopListening();

    return new Promise((resolve) => {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.02;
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
