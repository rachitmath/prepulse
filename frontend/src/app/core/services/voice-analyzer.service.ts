import { Injectable, signal } from '@angular/core';
import { DeliveryMetrics } from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class VoiceAnalyzerService {
  readonly micLevel = signal(0);
  readonly streamAttached = signal(false);

  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private sampleTimer: number | null = null;
  private dataArray: Uint8Array<ArrayBuffer> | null = null;

  private turnStartedAt = 0;
  private totalFrames = 0;
  private activeFrames = 0;
  private rmsSamples: number[] = [];

  attachStream(stream: MediaStream) {
    this.detach();
    const audioTracks = stream.getAudioTracks();
    if (!audioTracks.length) {
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as Record<string, typeof AudioContext>)['webkitAudioContext'];
    if (!AudioCtx) {
      return;
    }

    try {
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.65;
      source.connect(analyser);

      this.audioContext = ctx;
      this.sourceNode = source;
      this.analyser = analyser;
      this.dataArray = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      this.streamAttached.set(true);

      this.sampleTimer = window.setInterval(() => this.sampleFrame(), 100);
    } catch {
      this.detach();
    }
  }

  startTurn() {
    this.turnStartedAt = Date.now();
    this.totalFrames = 0;
    this.activeFrames = 0;
    this.rmsSamples = [];
  }

  finalizeTurn(answerText: string): DeliveryMetrics | undefined {
    const hedges = (
      answerText.match(
        /\b(maybe|i think|not sure|probably|kind of|sort of|i guess|don't know|umm+|uh+)\b/gi,
      ) || []
    ).length;

    const words = answerText.trim().split(/\s+/).filter(Boolean).length;
    const elapsedSec = Math.max(
      2,
      this.turnStartedAt ? (Date.now() - this.turnStartedAt) / 1000 : words / 2,
    );
    const wpm = Math.round((words / elapsedSec) * 60);

    if (!this.streamAttached() || this.totalFrames < 5) {
      return undefined;
    }

    const avgRms = this.rmsSamples.length
      ? this.rmsSamples.reduce((sum, v) => sum + v, 0) / this.rmsSamples.length
      : 0;

    // Energy steadiness & vocal projection (typical speech RMS in 0.02..0.18 range)
    const projectionScore = Math.min(100, Math.max(30, Math.round((avgRms / 0.1) * 85)));
    const activeRatio = this.totalFrames > 0 ? this.activeFrames / this.totalFrames : 0;
    const fluencyScore = Math.min(100, Math.max(35, Math.round(activeRatio * 125)));

    const paceBonus = wpm >= 95 && wpm <= 175 ? 10 : wpm >= 70 ? 4 : -6;
    const hedgePenalty = Math.min(24, hedges * 5);

    const acousticConfidence = Math.min(
      98,
      Math.max(
        30,
        Math.round(projectionScore * 0.45 + fluencyScore * 0.45 + paceBonus - hedgePenalty),
      ),
    );

    return {
      wpm,
      energyScore: projectionScore,
      fluencyScore,
      hedgingCount: hedges,
      acousticConfidence,
    };
  }

  detach() {
    if (this.sampleTimer !== null) {
      window.clearInterval(this.sampleTimer);
      this.sampleTimer = null;
    }
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // ignore disconnect errors
      }
      this.sourceNode = null;
    }
    if (this.audioContext) {
      void this.audioContext.close().catch(() => {});
      this.audioContext = null;
    }
    this.analyser = null;
    this.dataArray = null;
    this.streamAttached.set(false);
    this.micLevel.set(0);
  }

  private sampleFrame() {
    if (!this.analyser || !this.dataArray) return;
    this.analyser.getByteTimeDomainData(this.dataArray);

    let sumSquares = 0;
    for (let i = 0; i < this.dataArray.length; i++) {
      const normalized = (this.dataArray[i] - 128) / 128;
      sumSquares += normalized * normalized;
    }
    const rms = Math.sqrt(sumSquares / this.dataArray.length);
    this.micLevel.set(Math.min(100, Math.round(rms * 420)));

    if (this.turnStartedAt > 0) {
      this.totalFrames++;
      this.rmsSamples.push(rms);
      if (rms > 0.015) {
        this.activeFrames++;
      }
    }
  }
}
