import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { SpeechService } from '../../core/services/speech.service';
import { VoiceAnalyzerService } from '../../core/services/voice-analyzer.service';
import { InterviewMessage, InterviewSession } from '../../core/models/api.models';

const DEFAULT_SILENCE_AUTO_SUBMIT_MS = 6000;
const COUNTDOWN_SHOW_AFTER_MS = 1800;

@Component({
  selector: 'app-interview-room',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="meet-root">
      @if (loading()) {
        <div class="center-loading">
          <div class="spinner"></div>
          <p>Connecting to your AI Interview room...</p>
        </div>
      } @else if (session(); as sess) {
        @if (sess.status === 'created') {
          <!-- GOOGLE MEET / ZOOM STYLE PRE-JOIN GREEN ROOM -->
          <header class="lobby-header">
            <a routerLink="/dashboard" class="back-link">← Back to Setup</a>
            <div class="lobby-brand">
              <span class="brand-dot"></span>
              PrepPulse Meet • {{ sess.jobProfile.title }}
            </div>
          </header>

          @if (levelBanner()) {
            <div class="level-up-banner">{{ levelBanner() }}</div>
          }

          @if (error()) {
            <div class="error-banner lobby-err">{{ error() }}</div>
          }

          <main class="lobby-main">
            <section class="lobby-preview-tile">
              <video
                #cameraVideo
                autoplay
                playsinline
                muted
                class="tile-video mirror"
                [class.hidden]="!cameraActive()"
              ></video>

              @if (!cameraActive()) {
                <div class="avatar-fallback lg">
                  <div class="initial-circle">{{ candidateInitial() }}</div>
                  <div class="cam-off-hint">Camera is off</div>
                </div>
              }

              <div class="preview-overlay-controls">
                <button
                  type="button"
                  class="round-ctrl"
                  [class.off]="!micEnabled()"
                  (click)="toggleLobbyMic()"
                  title="Toggle Microphone"
                >
                  {{ micEnabled() ? '🎙️' : '🔇' }}
                </button>
                <button
                  type="button"
                  class="round-ctrl"
                  [class.off]="!cameraActive()"
                  (click)="cameraActive() ? stopCamera() : enableCamera()"
                  title="Toggle Camera"
                >
                  {{ cameraActive() ? '📹' : '🚫' }}
                </button>
              </div>

              <div class="tile-name-pill">
                {{ auth.user()?.fullName || 'You' }}
                @if (screenActive()) {
                  • 🖥️ Screen ready
                }
              </div>
            </section>

            <section class="lobby-join-panel">
              <span class="badge">{{ sess.jobProfile.category }} • {{ sess.jobProfile.level }}</span>
              <h1>Ready to join your interview?</h1>
              <p class="lobby-sub">
                Ava (AI Interviewer) is in the room with your
                <strong>{{ sess.jobProfile.title }}</strong> interview ({{ sess.totalQuestions }}
                questions).
              </p>

              <div class="lobby-checks">
                <button
                  type="button"
                  class="check-btn"
                  [class.ready]="cameraActive()"
                  (click)="cameraActive() ? stopCamera() : enableCamera()"
                >
                  <span>{{ cameraActive() ? '✓ Camera & Mic connected' : '📹 Enable Camera & Mic' }}</span>
                </button>

                <button
                  type="button"
                  class="check-btn"
                  [class.ready]="screenActive()"
                  (click)="screenActive() ? stopScreenShare() : enableScreenShare()"
                >
                  <span>{{ screenActive() ? '✓ Screen share connected' : '🖥️ Share Your Screen' }}</span>
                </button>
              </div>

              <label class="auto-toggle-row">
                <input
                  type="checkbox"
                  [checked]="autoSubmitEnabled()"
                  (change)="toggleAutoSubmit($event)"
                />
                <span>
                  <strong>Hands-free Auto-Submit:</strong> Automatically sends your answer after a
                  <strong>{{ silenceDelayMs() / 1000 }}s</strong> pause when you finish speaking
                  (adjustable in-call).
                </span>
              </label>

              <button
                type="button"
                class="join-call-btn"
                [disabled]="starting()"
                (click)="beginInterview()"
              >
                {{ starting() ? 'Joining Interview...' : 'Join Interview Now' }}
              </button>
            </section>
          </main>
        } @else {
          <!-- ACTIVE GOOGLE MEET / ZOOM / TEAMS CALL -->
          <header class="call-topbar">
            <div class="call-info">
              <span class="rec-badge">
                <span class="rec-dot"></span>
                LIVE
              </span>
              <span class="call-title">{{ sess.jobProfile.title }}</span>
              @if (sess.interviewType === 'behavioral') {
                <span class="mode-chip">Behavioral</span>
              }
              <span class="call-sep">•</span>
              <span class="call-q">
                Q{{ Math.max(1, sess.currentQuestionIndex) }}/{{ sess.totalQuestions }}
              </span>
            </div>

            <div class="call-meta-right">
              <span class="level-chip" [class.upgraded]="levelBanner()">
                Level: {{ sess.currentDifficulty }}
              </span>
              @if (lastConfidence() !== null) {
                <span class="conf-chip">Confidence: {{ lastConfidence() }}%</span>
              }
              <select
                class="voice-select"
                [ngModel]="speech.voiceName()"
                (ngModelChange)="speech.voiceName.set($event)"
                title="AI Interviewer Voice"
              >
                <option value="en-US-AvaNeural">Ava (Neural US)</option>
                <option value="en-US-AndrewNeural">Andrew (Neural US)</option>
                <option value="en-US-EmmaNeural">Emma (Neural US)</option>
                <option value="en-GB-SoniaNeural">Sonia (Neural UK)</option>
              </select>
              <span class="timer-chip">{{ formattedTime() }}</span>
              <span class="mode-chip" [class.gemini]="sess.aiProviderMode === 'gemini'">
                {{ sess.aiProviderMode === 'gemini' ? 'Gemini AI' : 'Demo AI' }}
              </span>
            </div>
          </header>

          @if (levelBanner()) {
            <div class="level-up-banner">{{ levelBanner() }}</div>
          }

          @if (error()) {
            <div class="error-banner call-err">{{ error() }}</div>
          }

          <div class="call-workspace" [class.with-drawer]="showTranscript()">
            <!-- VIDEO STAGE -->
            <section class="video-stage">
              <div class="stage-inner" [class.presenting]="screenActive()">
                @if (screenActive()) {
                  <!-- PRESENTATION STAGE (SHARED SCREEN + PARTICIPANT STRIP) -->
                  <div class="presentation-main">
                    <div class="presenting-banner">
                      <span>🖥️ You are presenting your screen</span>
                      <button type="button" class="stop-present-btn" (click)="stopScreenShare()">
                        Stop presenting
                      </button>
                    </div>
                    <video
                      #screenVideo
                      autoplay
                      playsinline
                      muted
                      class="presentation-video"
                    ></video>
                  </div>

                  <div class="participant-strip">
                    <!-- AI TILE (COMPACT) -->
                    <div
                      class="video-tile compact"
                      [class.speaking-ai]="speech.isSpeaking()"
                    >
                      <div class="ai-tile-body">
                        <div class="wave-ring" [class.active]="speech.isSpeaking()">
                          <div class="wave-ring-inner">
                            <div class="ai-avatar-circle sm">AI</div>
                          </div>
                        </div>
                      </div>
                      <div class="tile-name-pill">
                        <span>Ava (AI Interviewer)</span>
                        @if (speech.isSpeaking()) {
                          <span class="eq-bars"><i></i><i></i><i></i></span>
                        }
                      </div>
                    </div>

                    <!-- CANDIDATE TILE (COMPACT) -->
                    <div
                      class="video-tile compact"
                      [class.speaking-user]="userSpeakingNow()"
                    >
                      <video
                        #cameraVideo
                        autoplay
                        playsinline
                        muted
                        class="tile-video mirror"
                        [class.hidden]="!cameraActive()"
                      ></video>
                      @if (!cameraActive()) {
                        <div class="avatar-fallback sm">
                          <div class="initial-circle sm">{{ candidateInitial() }}</div>
                        </div>
                      }
                      <div class="tile-name-pill">
                        <span>{{ auth.user()?.fullName || 'You' }}</span>
                        <span class="mic-mini">{{ speech.isListening() ? '🎙️' : '🔇' }}</span>
                      </div>
                    </div>
                  </div>
                } @else {
                  <!-- GALLERY 50/50 MEET VIEW -->
                  <div class="gallery-grid">
                    <!-- AI INTERVIEWER TILE -->
                    <div
                      class="video-tile"
                      [class.speaking-ai]="speech.isSpeaking()"
                    >
                      <div class="ai-tile-body">
                        <div class="wave-ring" [class.active]="speech.isSpeaking()">
                          <div class="wave-ring-inner">
                            <div class="ai-avatar-circle">Ava</div>
                          </div>
                        </div>
                        <div class="ai-role-tag">
                          {{
                            speech.isSpeaking()
                              ? 'Asking question...'
                              : thinking()
                                ? 'Evaluating response...'
                                : 'Listening to you'
                          }}
                        </div>
                      </div>

                      <div class="tile-name-pill">
                        <span>Ava • AI Interviewer</span>
                        @if (speech.isSpeaking()) {
                          <span class="eq-bars"><i></i><i></i><i></i></span>
                        }
                      </div>
                    </div>

                    <!-- CANDIDATE WEBCAM TILE -->
                    <div
                      class="video-tile"
                      [class.speaking-user]="userSpeakingNow()"
                    >
                      <video
                        #cameraVideo
                        autoplay
                        playsinline
                        muted
                        class="tile-video mirror"
                        [class.hidden]="!cameraActive()"
                      ></video>

                      @if (!cameraActive()) {
                        <div class="avatar-fallback">
                          <div class="initial-circle">{{ candidateInitial() }}</div>
                          <div class="cam-off-hint">Camera turned off</div>
                        </div>
                      }

                      <div class="tile-name-pill">
                        <span>{{ auth.user()?.fullName || 'You' }} (Candidate)</span>
                        @if (voiceAnalyzer.streamAttached() && speech.isListening()) {
                          <span class="mic-meter" title="Live Mic Energy">
                            <span class="mic-meter-fill" [style.width.%]="voiceAnalyzer.micLevel()"></span>
                          </span>
                        }
                        <span class="mic-mini">{{ speech.isListening() ? '🎙️' : '🔇' }}</span>
                      </div>
                    </div>
                  </div>
                }
              </div>

              <!-- LIVE CLOSED CAPTIONS & AUTO-SUBMIT COUNTDOWN BAR -->
              @if (showCaptions()) {
                <div class="captions-overlay">
                  @if (thinking()) {
                    <div class="caption-line">
                      <span class="cap-speaker ai">Ava</span>
                      <span class="cap-text">Analyzing your answer and preparing next question...</span>
                    </div>
                  } @else if (speech.isSpeaking() && latestAiMessage(); as q) {
                    <div class="caption-line">
                      <span class="cap-speaker ai">Ava</span>
                      <span class="cap-text">{{ q.content }}</span>
                    </div>
                  } @else {
                    <div class="caption-line">
                      <span class="cap-speaker user">You</span>
                      <span class="cap-text">
                        @if (answerText.trim()) {
                          {{ answerText }}
                        } @else if (speech.isListening()) {
                          Listening... start speaking your answer naturally
                        } @else if (!speech.sttSupported) {
                          Voice recognition unavailable in this browser — type your answer in the Transcript panel
                        } @else {
                          Microphone muted — unmute below to speak
                        }
                      </span>
                    </div>

                    @if (autoSubmitCountdownSec() !== null) {
                      <div class="autosend-bar">
                        <div class="autosend-info">
                          <span>
                            ⚡ Auto-submitting answer in
                            <strong>{{ autoSubmitCountdownSec() }}s</strong> (keep speaking to continue)
                          </span>
                          <div class="autosend-btns">
                            <button type="button" class="mini-pill-btn" (click)="cancelPendingCountdown()">
                              Keep thinking
                            </button>
                            <button
                              type="button"
                              class="mini-pill-btn primary"
                              (click)="submitCurrentAnswer()"
                            >
                              Send now
                            </button>
                          </div>
                        </div>
                        <div class="autosend-track">
                          <div
                            class="autosend-fill"
                            [style.width.%]="autoSubmitProgressPct()"
                          ></div>
                        </div>
                      </div>
                    }
                  }
                </div>
              }
            </section>

            <!-- RIGHT TRANSCRIPT SIDEBAR (KEPT & INTEGRATED INTO MEET LAYOUT) -->
            @if (showTranscript()) {
              <aside class="transcript-drawer">
                <div class="drawer-header">
                  <div>
                    <h3>Live Transcript</h3>
                    <span class="drawer-sub">
                      @if (latestAiMessage(); as activeQ) {
                        Topic: {{ activeQ.questionTopic || 'General' }}
                      }
                    </span>
                  </div>
                  <button
                    type="button"
                    class="close-drawer-btn"
                    (click)="showTranscript.set(false)"
                    title="Hide Transcript"
                  >
                    ✕
                  </button>
                </div>

                <div class="drawer-messages">
                  @for (msg of sess.messages || []; track msg.id) {
                    <div
                      class="t-msg"
                      [class.ai]="msg.role === 'ai'"
                      [class.candidate]="msg.role === 'candidate'"
                    >
                      <div class="t-head">
                        <span>
                          {{ msg.role === 'ai' ? 'Ava (AI)' : 'You' }}
                          @if (msg.questionDifficulty) {
                            • {{ msg.questionDifficulty }}
                          }
                        </span>
                        @if (msg.answerScore !== null && msg.answerScore !== undefined) {
                          <span class="t-score">
                            {{ msg.answerScore }}/100
                            @if (msg.confidenceScore !== null && msg.confidenceScore !== undefined) {
                              • {{ msg.confidenceScore }}% conf
                            }
                          </span>
                        }
                      </div>
                      <div class="t-body">{{ msg.content }}</div>
                      @if (msg.evaluationNote) {
                        <div class="t-note">{{ msg.evaluationNote }}</div>
                      }
                    </div>
                  }
                </div>

                <div class="drawer-footer">
                  <textarea
                    class="draft-input"
                    rows="3"
                    [(ngModel)]="answerText"
                    (ngModelChange)="onManualDraftInput()"
                    [disabled]="submitting()"
                    placeholder="Live speech appears here automatically (or type to edit/send)..."
                  ></textarea>
                  <div class="drawer-foot-actions">
                    <span class="foot-hint">
                      {{ autoSubmitEnabled() ? 'Auto-sends on pause' : 'Manual send mode' }}
                    </span>
                    <button
                      type="button"
                      class="send-fallback-btn"
                      [disabled]="submitting() || answerText.trim().length < 2"
                      (click)="submitCurrentAnswer()"
                    >
                      {{ submitting() ? 'Sending...' : 'Send Now' }}
                    </button>
                  </div>
                </div>
              </aside>
            }
          </div>

          <!-- GOOGLE MEET / ZOOM FLOATING BOTTOM CONTROL BAR -->
          <footer class="meet-dock">
            <div class="dock-pill">
              <button
                type="button"
                class="dock-btn"
                [class.muted]="!speech.isListening()"
                [class.listening]="speech.isListening()"
                (click)="toggleMic()"
                [title]="speech.isListening() ? 'Mute Microphone' : 'Unmute & Speak'"
              >
                <span class="dock-ico">{{ speech.isListening() ? '🎙️' : '🔇' }}</span>
                <span class="dock-lbl">{{ speech.isListening() ? 'Mic On' : 'Muted' }}</span>
              </button>

              <button
                type="button"
                class="dock-btn"
                [class.muted]="!cameraActive()"
                (click)="cameraActive() ? stopCamera() : enableCamera()"
                title="Toggle Camera"
              >
                <span class="dock-ico">{{ cameraActive() ? '📹' : '🚫' }}</span>
                <span class="dock-lbl">{{ cameraActive() ? 'Cam On' : 'Cam Off' }}</span>
              </button>

              <button
                type="button"
                class="dock-btn"
                [class.active-blue]="screenActive()"
                (click)="screenActive() ? stopScreenShare() : enableScreenShare()"
                title="Present Screen"
              >
                <span class="dock-ico">🖥️</span>
                <span class="dock-lbl">{{ screenActive() ? 'Presenting' : 'Present' }}</span>
              </button>

              <button
                type="button"
                class="dock-btn"
                [class.active-indigo]="autoSubmitEnabled()"
                (click)="autoSubmitEnabled.set(!autoSubmitEnabled())"
                title="Toggle Hands-free Auto-Submit on Pause"
              >
                <span class="dock-ico">⚡</span>
                <span class="dock-lbl">{{ autoSubmitEnabled() ? 'Auto-Send' : 'Manual' }}</span>
              </button>

              @if (autoSubmitEnabled()) {
                <select
                  class="dock-delay-select"
                  [ngModel]="silenceDelayMs()"
                  (ngModelChange)="silenceDelayMs.set(+$event)"
                  title="Auto-Submit Pause Delay"
                >
                  <option [ngValue]="4000">4s pause</option>
                  <option [ngValue]="6000">6s pause</option>
                  <option [ngValue]="8000">8s pause</option>
                  <option [ngValue]="12000">12s pause</option>
                </select>
              }

              <button
                type="button"
                class="dock-btn"
                [class.active-indigo]="showCaptions()"
                (click)="showCaptions.set(!showCaptions())"
                title="Toggle Live Captions"
              >
                <span class="dock-ico">CC</span>
                <span class="dock-lbl">Captions</span>
              </button>

              <button
                type="button"
                class="dock-btn"
                [class.active-indigo]="showTranscript()"
                (click)="showTranscript.set(!showTranscript())"
                title="Toggle Transcript Panel"
              >
                <span class="dock-ico">💬</span>
                <span class="dock-lbl">Transcript ({{ sess.messages?.length || 0 }})</span>
              </button>

              <button
                type="button"
                class="dock-btn"
                [class.muted]="speech.ttsMuted()"
                (click)="speech.toggleMute()"
                title="Mute/Unmute AI Voice"
              >
                <span class="dock-ico">{{ speech.ttsMuted() ? '🔈' : '🔊' }}</span>
                <span class="dock-lbl">
                  {{
                    speech.ttsMuted()
                      ? 'AI Muted'
                      : speech.audioMode() === 'neural'
                        ? 'HD Voice'
                        : 'Fallback Voice'
                  }}
                </span>
              </button>

              <button
                type="button"
                class="hangup-btn"
                [disabled]="submitting()"
                (click)="endInterviewEarly()"
                title="End Interview & View Score"
              >
                📞 End & Score
              </button>
            </div>
          </footer>
        }
      }
    </div>
  `,
  styles: [
    `
      .meet-root {
        min-height: 100vh;
        height: 100vh;
        display: flex;
        flex-direction: column;
        background: #0b0f17;
        color: #f8fafc;
        overflow: hidden;
      }
      .center-loading {
        flex: 1;
        display: grid;
        place-content: center;
        justify-items: center;
        gap: 14px;
        color: var(--text-secondary);
      }
      .spinner {
        width: 34px;
        height: 34px;
        border-radius: 50%;
        border: 3px solid rgba(99, 102, 241, 0.25);
        border-top-color: #6366f1;
        animation: spin 0.8s linear infinite;
      }
      @keyframes spin {
        to {
          transform: rotate(360deg);
        }
      }

      /* LOBBY */
      .lobby-header {
        padding: 16px 28px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        border-bottom: 1px solid rgba(148, 163, 184, 0.12);
      }
      .back-link {
        font-size: 0.88rem;
        color: var(--text-secondary);
      }
      .back-link:hover {
        color: #fff;
      }
      .lobby-brand {
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 600;
        font-size: 0.92rem;
      }
      .brand-dot {
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: #6366f1;
      }
      .lobby-err {
        max-width: 1100px;
        margin: 12px auto 0;
      }
      .lobby-main {
        flex: 1;
        max-width: 1120px;
        width: 100%;
        margin: 0 auto;
        padding: 28px 24px;
        display: grid;
        grid-template-columns: 1.25fr 0.85fr;
        gap: 36px;
        align-items: center;
      }
      .lobby-preview-tile {
        position: relative;
        aspect-ratio: 16 / 9;
        border-radius: 18px;
        overflow: hidden;
        background: #141923;
        border: 1px solid rgba(148, 163, 184, 0.18);
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
      }
      .preview-overlay-controls {
        position: absolute;
        bottom: 16px;
        left: 50%;
        transform: translateX(-50%);
        display: flex;
        gap: 14px;
      }
      .round-ctrl {
        width: 48px;
        height: 48px;
        border-radius: 50%;
        border: 1px solid rgba(255, 255, 255, 0.25);
        background: rgba(15, 23, 42, 0.72);
        backdrop-filter: blur(8px);
        color: #fff;
        font-size: 1.15rem;
        cursor: pointer;
      }
      .round-ctrl.off {
        background: #dc2626;
        border-color: #ef4444;
      }
      .lobby-join-panel {
        display: grid;
        gap: 16px;
      }
      .lobby-join-panel h1 {
        margin: 0;
        font-size: 1.85rem;
        letter-spacing: -0.02em;
      }
      .lobby-sub {
        margin: 0;
        color: var(--text-secondary);
        line-height: 1.55;
      }
      .lobby-checks {
        display: grid;
        gap: 10px;
      }
      .check-btn {
        padding: 12px 14px;
        border-radius: 11px;
        border: 1px solid rgba(148, 163, 184, 0.2);
        background: #141923;
        color: #e2e8f0;
        text-align: left;
        font-weight: 600;
        cursor: pointer;
      }
      .check-btn.ready {
        border-color: rgba(16, 185, 129, 0.45);
        background: rgba(16, 185, 129, 0.12);
        color: #6ee7b7;
      }
      .auto-toggle-row {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding: 12px;
        border-radius: 11px;
        background: rgba(99, 102, 241, 0.1);
        border: 1px solid rgba(99, 102, 241, 0.28);
        font-size: 0.84rem;
        color: #cbd5e1;
        cursor: pointer;
      }
      .join-call-btn {
        padding: 14px 24px;
        border-radius: 999px;
        border: none;
        background: linear-gradient(135deg, #4f46e5, #6366f1);
        color: #fff;
        font-size: 1rem;
        font-weight: 700;
        cursor: pointer;
        box-shadow: 0 12px 30px -8px rgba(79, 70, 229, 0.75);
      }

      /* ACTIVE CALL HEADER */
      .call-topbar {
        height: 52px;
        padding: 0 20px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        border-bottom: 1px solid rgba(148, 163, 184, 0.12);
        background: #0e131d;
        flex-shrink: 0;
      }
      .call-info,
      .call-meta-right {
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 0.86rem;
      }
      .rec-badge {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 3px 9px;
        border-radius: 999px;
        background: rgba(239, 68, 68, 0.16);
        color: #fca5a5;
        font-weight: 700;
        font-size: 0.72rem;
      }
      .rec-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #ef4444;
        animation: blink 1.4s infinite;
      }
      @keyframes blink {
        0%,
        100% {
          opacity: 1;
        }
        50% {
          opacity: 0.35;
        }
      }
      .call-title {
        font-weight: 600;
      }
      .call-sep,
      .call-q {
        color: var(--text-secondary);
      }
      .timer-chip,
      .mode-chip,
      .voice-select {
        padding: 4px 10px;
        border-radius: 8px;
        background: #171e2c;
        border: 1px solid rgba(148, 163, 184, 0.16);
        color: #f8fafc;
        font-family: 'JetBrains Mono', monospace;
        font-size: 0.78rem;
      }
      .voice-select {
        font-family: inherit;
        cursor: pointer;
      }
      .mode-chip.gemini {
        color: #6ee7b7;
        border-color: rgba(16, 185, 129, 0.35);
      }
      .level-chip,
      .conf-chip {
        padding: 4px 10px;
        border-radius: 8px;
        font-size: 0.78rem;
        font-weight: 600;
        background: rgba(99, 102, 241, 0.16);
        border: 1px solid rgba(99, 102, 241, 0.35);
        color: #c7d2fe;
      }
      .level-chip.upgraded {
        background: rgba(16, 185, 129, 0.22);
        border-color: rgba(16, 185, 129, 0.5);
        color: #6ee7b7;
      }
      .conf-chip {
        background: rgba(16, 185, 129, 0.14);
        border-color: rgba(16, 185, 129, 0.32);
        color: #6ee7b7;
      }
      .level-up-banner {
        margin: 8px 20px 0;
        padding: 9px 14px;
        border-radius: 10px;
        background: rgba(16, 185, 129, 0.16);
        border: 1px solid rgba(16, 185, 129, 0.45);
        color: #a7f3d0;
        font-size: 0.85rem;
        font-weight: 600;
        text-align: center;
      }
      .mic-meter {
        width: 34px;
        height: 5px;
        border-radius: 999px;
        background: rgba(148, 163, 184, 0.25);
        overflow: hidden;
      }
      .mic-meter-fill {
        display: block;
        height: 100%;
        background: #10b981;
        transition: width 0.08s linear;
      }
      .call-err {
        margin: 8px 20px 0;
      }

      /* WORKSPACE */
      .call-workspace {
        flex: 1;
        min-height: 0;
        display: grid;
        grid-template-columns: 1fr;
        gap: 14px;
        padding: 14px 18px 8px;
      }
      .call-workspace.with-drawer {
        grid-template-columns: 1fr 370px;
      }

      /* VIDEO STAGE */
      .video-stage {
        position: relative;
        min-height: 0;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .stage-inner {
        flex: 1;
        min-height: 0;
        display: flex;
      }
      .gallery-grid {
        width: 100%;
        height: 100%;
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 14px;
        align-items: center;
      }
      .stage-inner.presenting {
        display: grid;
        grid-template-columns: 1fr 250px;
        gap: 14px;
      }
      .presentation-main {
        position: relative;
        height: 100%;
        min-height: 0;
        background: #060910;
        border-radius: 16px;
        border: 1px solid rgba(99, 102, 241, 0.4);
        overflow: hidden;
        display: flex;
        flex-direction: column;
      }
      .presenting-banner {
        padding: 7px 14px;
        background: rgba(79, 70, 229, 0.22);
        border-bottom: 1px solid rgba(99, 102, 241, 0.3);
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 0.8rem;
        font-weight: 600;
      }
      .stop-present-btn {
        border: none;
        background: rgba(239, 68, 68, 0.2);
        color: #fca5a5;
        padding: 4px 10px;
        border-radius: 6px;
        font-size: 0.75rem;
        font-weight: 600;
        cursor: pointer;
      }
      .presentation-video {
        flex: 1;
        width: 100%;
        min-height: 0;
        object-fit: contain;
        background: #04060b;
      }
      .participant-strip {
        display: grid;
        grid-template-rows: 1fr 1fr;
        gap: 12px;
        min-height: 0;
      }

      /* VIDEO TILES */
      .video-tile {
        position: relative;
        width: 100%;
        height: 100%;
        min-height: 220px;
        max-height: 100%;
        border-radius: 16px;
        overflow: hidden;
        background: radial-gradient(circle at 50% 35%, #1c2436, #111622);
        border: 2px solid rgba(148, 163, 184, 0.14);
        transition: border-color 0.2s ease, box-shadow 0.2s ease;
      }
      .video-tile.compact {
        min-height: 0;
      }
      .video-tile.speaking-ai {
        border-color: #6366f1;
        box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.28);
      }
      .video-tile.speaking-user {
        border-color: #10b981;
        box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.28);
      }
      .tile-video {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
      .tile-video.mirror {
        transform: scaleX(-1);
      }
      .hidden {
        display: none;
      }
      .ai-tile-body,
      .avatar-fallback {
        width: 100%;
        height: 100%;
        display: grid;
        place-content: center;
        justify-items: center;
        gap: 12px;
      }
      .wave-ring {
        padding: 14px;
        border-radius: 50%;
        background: rgba(99, 102, 241, 0.08);
        transition: transform 0.25s ease, background 0.25s ease;
      }
      .wave-ring.active {
        background: rgba(99, 102, 241, 0.22);
        animation: pulseRing 1.2s infinite ease-in-out;
      }
      @keyframes pulseRing {
        0%,
        100% {
          transform: scale(1);
        }
        50% {
          transform: scale(1.09);
        }
      }
      .wave-ring-inner {
        padding: 10px;
        border-radius: 50%;
        background: rgba(139, 92, 246, 0.18);
      }
      .ai-avatar-circle,
      .initial-circle {
        width: 88px;
        height: 88px;
        border-radius: 50%;
        display: grid;
        place-items: center;
        font-size: 1.5rem;
        font-weight: 800;
        background: linear-gradient(135deg, #4f46e5, #7c3aed);
        color: #fff;
      }
      .initial-circle {
        background: linear-gradient(135deg, #059669, #10b981);
      }
      .ai-avatar-circle.sm,
      .initial-circle.sm {
        width: 56px;
        height: 56px;
        font-size: 1.05rem;
      }
      .ai-role-tag,
      .cam-off-hint {
        font-size: 0.82rem;
        color: var(--text-secondary);
      }
      .tile-name-pill {
        position: absolute;
        left: 12px;
        bottom: 12px;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 5px 11px;
        border-radius: 8px;
        background: rgba(9, 13, 22, 0.72);
        backdrop-filter: blur(8px);
        font-size: 0.78rem;
        font-weight: 600;
      }
      .eq-bars {
        display: inline-flex;
        align-items: flex-end;
        gap: 2px;
        height: 12px;
      }
      .eq-bars i {
        width: 3px;
        background: #818cf8;
        border-radius: 2px;
        animation: eq 0.7s infinite alternate;
      }
      .eq-bars i:nth-child(2) {
        animation-delay: 0.2s;
      }
      .eq-bars i:nth-child(3) {
        animation-delay: 0.4s;
      }
      @keyframes eq {
        from {
          height: 4px;
        }
        to {
          height: 12px;
        }
      }

      /* LIVE CAPTIONS & AUTO-SUBMIT COUNTDOWN */
      .captions-overlay {
        background: rgba(15, 20, 32, 0.92);
        border: 1px solid rgba(148, 163, 184, 0.18);
        border-radius: 12px;
        padding: 11px 16px;
        display: grid;
        gap: 8px;
        flex-shrink: 0;
      }
      .caption-line {
        display: flex;
        align-items: baseline;
        gap: 10px;
        font-size: 0.92rem;
        line-height: 1.45;
      }
      .cap-speaker {
        font-size: 0.74rem;
        font-weight: 700;
        text-transform: uppercase;
        padding: 2px 8px;
        border-radius: 6px;
        flex-shrink: 0;
      }
      .cap-speaker.ai {
        background: rgba(99, 102, 241, 0.25);
        color: #c7d2fe;
      }
      .cap-speaker.user {
        background: rgba(16, 185, 129, 0.22);
        color: #6ee7b7;
      }
      .autosend-bar {
        display: grid;
        gap: 6px;
        padding-top: 4px;
        border-top: 1px solid rgba(148, 163, 184, 0.12);
      }
      .autosend-info {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
        font-size: 0.78rem;
        color: #fcd34d;
        flex-wrap: wrap;
      }
      .autosend-btns {
        display: flex;
        gap: 6px;
      }
      .mini-pill-btn {
        border: 1px solid rgba(148, 163, 184, 0.25);
        background: #1e293b;
        color: #e2e8f0;
        border-radius: 999px;
        padding: 3px 10px;
        font-size: 0.74rem;
        font-weight: 600;
        cursor: pointer;
      }
      .mini-pill-btn.primary {
        background: #4f46e5;
        border-color: #6366f1;
        color: #fff;
      }
      .autosend-track {
        height: 4px;
        border-radius: 999px;
        background: rgba(148, 163, 184, 0.2);
        overflow: hidden;
      }
      .autosend-fill {
        height: 100%;
        background: linear-gradient(90deg, #f59e0b, #10b981);
        transition: width 0.18s linear;
      }

      /* RIGHT TRANSCRIPT DRAWER */
      .transcript-drawer {
        background: #111622;
        border: 1px solid rgba(148, 163, 184, 0.16);
        border-radius: 16px;
        display: grid;
        grid-template-rows: auto 1fr auto;
        min-height: 0;
        overflow: hidden;
      }
      .drawer-header {
        padding: 13px 16px;
        border-bottom: 1px solid rgba(148, 163, 184, 0.12);
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .drawer-header h3 {
        margin: 0;
        font-size: 0.96rem;
      }
      .drawer-sub {
        font-size: 0.74rem;
        color: #a5b4fc;
      }
      .close-drawer-btn {
        border: none;
        background: transparent;
        color: var(--text-secondary);
        font-size: 1rem;
        cursor: pointer;
      }
      .drawer-messages {
        padding: 12px 14px;
        overflow-y: auto;
        display: grid;
        gap: 10px;
        align-content: start;
      }
      .t-msg {
        padding: 10px 12px;
        border-radius: 11px;
        font-size: 0.85rem;
        display: grid;
        gap: 5px;
      }
      .t-msg.ai {
        background: rgba(99, 102, 241, 0.11);
        border: 1px solid rgba(99, 102, 241, 0.25);
      }
      .t-msg.candidate {
        background: rgba(16, 185, 129, 0.08);
        border: 1px solid rgba(16, 185, 129, 0.22);
      }
      .t-head {
        display: flex;
        justify-content: space-between;
        font-size: 0.72rem;
        font-weight: 700;
        color: var(--text-secondary);
      }
      .t-score {
        color: #6ee7b7;
      }
      .t-body {
        line-height: 1.45;
      }
      .t-note {
        font-size: 0.74rem;
        color: #a5b4fc;
        border-top: 1px solid rgba(148, 163, 184, 0.12);
        padding-top: 4px;
      }
      .drawer-footer {
        padding: 12px;
        border-top: 1px solid rgba(148, 163, 184, 0.12);
        background: #0d121c;
        display: grid;
        gap: 8px;
      }
      .draft-input {
        width: 100%;
        background: #171e2c;
        border: 1px solid rgba(148, 163, 184, 0.2);
        border-radius: 9px;
        color: #f8fafc;
        padding: 8px 10px;
        font-size: 0.84rem;
        resize: none;
        outline: none;
      }
      .drawer-foot-actions {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .foot-hint {
        font-size: 0.74rem;
        color: var(--text-secondary);
      }
      .send-fallback-btn {
        border: none;
        background: #4f46e5;
        color: #fff;
        padding: 6px 13px;
        border-radius: 8px;
        font-size: 0.78rem;
        font-weight: 600;
        cursor: pointer;
      }
      .send-fallback-btn:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }

      /* BOTTOM MEETING DOCK */
      .meet-dock {
        padding: 10px 16px 14px;
        display: flex;
        justify-content: center;
        flex-shrink: 0;
      }
      .dock-pill {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 12px;
        border-radius: 999px;
        background: #141a26;
        border: 1px solid rgba(148, 163, 184, 0.18);
        box-shadow: 0 18px 40px rgba(0, 0, 0, 0.55);
        flex-wrap: wrap;
        justify-content: center;
      }
      .dock-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 8px 13px;
        border-radius: 999px;
        border: none;
        background: #232b3b;
        color: #f1f5f9;
        font-size: 0.8rem;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .dock-btn:hover {
        background: #2f394e;
      }
      .dock-btn.listening {
        background: rgba(16, 185, 129, 0.22);
        color: #6ee7b7;
        box-shadow: 0 0 0 1px rgba(16, 185, 129, 0.45);
      }
      .dock-btn.muted {
        background: rgba(239, 68, 68, 0.22);
        color: #fca5a5;
      }
      .dock-btn.active-blue {
        background: #2563eb;
        color: #fff;
      }
      .dock-btn.active-indigo {
        background: rgba(99, 102, 241, 0.28);
        color: #c7d2fe;
      }
      .dock-delay-select {
        padding: 8px 10px;
        border-radius: 999px;
        border: 1px solid rgba(99, 102, 241, 0.35);
        background: #1b2232;
        color: #c7d2fe;
        font-size: 0.78rem;
        font-weight: 600;
        cursor: pointer;
        outline: none;
      }
      .hangup-btn {
        border: none;
        background: #dc2626;
        color: #fff;
        padding: 8px 16px;
        border-radius: 999px;
        font-size: 0.82rem;
        font-weight: 700;
        cursor: pointer;
      }
      .hangup-btn:hover:not(:disabled) {
        background: #b91c1c;
      }

      @media (max-width: 980px) {
        .meet-root {
          height: auto;
          overflow: auto;
        }
        .lobby-main,
        .call-workspace.with-drawer,
        .gallery-grid,
        .stage-inner.presenting {
          grid-template-columns: 1fr;
        }
        .dock-lbl {
          display: none;
        }
      }
    `,
  ],
})
export class InterviewRoomComponent implements OnInit, OnDestroy {
  protected readonly Math = Math;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  readonly auth = inject(AuthService);
  readonly speech = inject(SpeechService);
  readonly voiceAnalyzer = inject(VoiceAnalyzerService);

  private cameraEl?: ElementRef<HTMLVideoElement>;
  private screenEl?: ElementRef<HTMLVideoElement>;

  @ViewChild('cameraVideo')
  set cameraVideoSetter(ref: ElementRef<HTMLVideoElement> | undefined) {
    this.cameraEl = ref;
    if (ref && this.cameraStream) {
      ref.nativeElement.srcObject = this.cameraStream;
    }
  }

  @ViewChild('screenVideo')
  set screenVideoSetter(ref: ElementRef<HTMLVideoElement> | undefined) {
    this.screenEl = ref;
    if (ref && this.screenStream) {
      ref.nativeElement.srcObject = this.screenStream;
    }
  }

  readonly session = signal<InterviewSession | null>(null);
  readonly loading = signal(true);
  readonly starting = signal(false);
  readonly submitting = signal(false);
  readonly thinking = signal(false);
  readonly cameraActive = signal(false);
  readonly screenActive = signal(false);
  readonly micEnabled = signal(true);
  readonly autoSubmitEnabled = signal(true);
  readonly silenceDelayMs = signal(DEFAULT_SILENCE_AUTO_SUBMIT_MS);
  readonly showCaptions = signal(true);
  readonly showTranscript = signal(true);
  readonly elapsedSeconds = signal(0);
  readonly error = signal('');
  readonly lastConfidence = signal<number | null>(null);
  readonly levelBanner = signal('');

  readonly autoSubmitCountdownSec = signal<string | null>(null);
  readonly autoSubmitProgressPct = signal(0);

  answerText = '';

  private cameraStream: MediaStream | null = null;
  private screenStream: MediaStream | null = null;
  private timerHandle: number | null = null;
  private silenceHandle: number | null = null;
  private micMutedByUser = false;

  readonly candidateInitial = computed(() => {
    const name = this.auth.user()?.fullName?.trim();
    return name ? name.charAt(0).toUpperCase() : 'Y';
  });

  readonly latestAiMessage = computed<InterviewMessage | null>(() => {
    const msgs = this.session()?.messages || [];
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].role === 'ai') return msgs[i];
    }
    return null;
  });

  readonly userSpeakingNow = computed(() => {
    if (!this.speech.isListening()) return false;
    return Boolean(this.speech.interimTranscript().trim());
  });

  readonly formattedTime = computed(() => {
    const total = this.elapsedSeconds();
    const mins = Math.floor(total / 60)
      .toString()
      .padStart(2, '0');
    const secs = (total % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
  });

  constructor() {
    effect(() => {
      const combined = this.speech.combinedTranscript();
      if (this.speech.isListening() && combined) {
        this.answerText = combined;
      }
    });
  }

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      void this.router.navigate(['/dashboard']);
      return;
    }

    this.api.getInterview(id).subscribe({
      next: (sess) => {
        this.loading.set(false);
        if (sess.status === 'completed') {
          void this.router.navigate(['/report', sess.id]);
          return;
        }
        this.session.set(sess);
        this.elapsedSeconds.set(sess.durationSeconds || 0);
        if (sess.status === 'in_progress') {
          this.startTimer();
          this.startSilenceMonitor();
          const latest = this.latestAiMessage();
          if (latest) {
            void this.playQuestionAndListen(latest.content);
          }
        }
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.message || 'Could not load interview session.');
      },
    });
  }

  ngOnDestroy() {
    this.stopTimer();
    this.stopSilenceMonitor();
    this.stopCamera();
    this.stopScreenShare();
    this.voiceAnalyzer.detach();
    this.speech.stopListening();
    this.speech.stopSpeaking();
  }

  toggleLobbyMic() {
    this.micEnabled.update((v) => !v);
    this.micMutedByUser = !this.micEnabled();
    if (this.cameraStream) {
      this.cameraStream.getAudioTracks().forEach((t) => {
        t.enabled = this.micEnabled();
      });
    }
  }

  toggleAutoSubmit(event: Event) {
    const checked = (event.target as HTMLInputElement).checked;
    this.autoSubmitEnabled.set(checked);
  }

  async enableCamera() {
    this.error.set('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
      this.stopCamera();
      stream.getAudioTracks().forEach((t) => {
        t.enabled = this.micEnabled();
      });
      this.cameraStream = stream;
      this.cameraActive.set(true);
      this.voiceAnalyzer.attachStream(stream);
      if (this.cameraEl) {
        this.cameraEl.nativeElement.srcObject = stream;
      }
    } catch {
      this.error.set('Camera or microphone permission was denied or unavailable.');
    }
  }

  stopCamera() {
    this.voiceAnalyzer.detach();
    if (this.cameraStream) {
      this.cameraStream.getTracks().forEach((t) => t.stop());
      this.cameraStream = null;
    }
    this.cameraActive.set(false);
  }

  async enableScreenShare() {
    this.error.set('');
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      this.stopScreenShare();
      this.screenStream = stream;
      this.screenActive.set(true);
      const [track] = stream.getVideoTracks();
      if (track) {
        track.onended = () => {
          this.screenActive.set(false);
          this.screenStream = null;
        };
      }
      if (this.screenEl) {
        this.screenEl.nativeElement.srcObject = stream;
      }
    } catch {
      this.error.set('Screen sharing was cancelled or blocked by the browser.');
    }
  }

  stopScreenShare() {
    if (this.screenStream) {
      this.screenStream.getTracks().forEach((t) => t.stop());
      this.screenStream = null;
    }
    this.screenActive.set(false);
  }

  beginInterview() {
    const sess = this.session();
    if (!sess) return;

    this.error.set('');
    this.starting.set(true);
    this.api
      .startInterview(sess.id, {
        cameraEnabled: this.cameraActive(),
        screenShareEnabled: this.screenActive(),
      })
      .subscribe({
        next: (res) => {
          this.starting.set(false);
          this.session.set(res.session);
          this.startTimer();
          this.startSilenceMonitor();
          if (res.aiMessage) {
            void this.playQuestionAndListen(res.aiMessage.content);
          }
        },
        error: (err) => {
          this.starting.set(false);
          this.error.set(err?.error?.message || 'Failed to start AI interview.');
        },
      });
  }

  toggleMic() {
    if (this.speech.isListening()) {
      this.micMutedByUser = true;
      this.micEnabled.set(false);
      this.speech.stopListening();
      this.clearCountdown();
    } else {
      this.micMutedByUser = false;
      this.micEnabled.set(true);
      this.speech.stopSpeaking();
      this.speech.startListening(this.answerText);
    }
  }

  onManualDraftInput() {
    if (this.speech.isListening()) {
      this.speech.recognizedFinalText.set(this.answerText);
      this.speech.lastSpeechActivityAt.set(0);
    }
    this.clearCountdown();
  }

  cancelPendingCountdown() {
    this.speech.lastSpeechActivityAt.set(Date.now());
    this.clearCountdown();
  }

  submitCurrentAnswer() {
    const sess = this.session();
    const cleaned = this.answerText.trim();
    if (!sess || cleaned.length < 2 || this.submitting()) return;

    this.clearCountdown();
    this.speech.stopListening();
    this.speech.stopSpeaking();
    this.error.set('');
    this.submitting.set(true);
    this.thinking.set(true);

    const screenSnapshotBase64 = this.captureScreenSnapshot();
    const deliveryMetrics = this.voiceAnalyzer.finalizeTurn(cleaned);

    this.api
      .submitAnswer(sess.id, {
        answer: cleaned,
        screenSnapshotBase64,
        cameraEnabled: this.cameraActive(),
        screenShareEnabled: this.screenActive(),
        durationSeconds: this.elapsedSeconds(),
        deliveryMetrics,
      })
      .subscribe({
        next: (res) => {
          this.submitting.set(false);
          this.thinking.set(false);
          this.answerText = '';
          this.speech.resetTranscript();
          this.session.set(res.session);
          this.lastConfidence.set(res.candidateFeedback.confidenceScore);

          if (res.candidateFeedback.difficultyDirection === 'up') {
            this.levelBanner.set(
              `Level Up! Strong & confident answer — stepping up to ${res.candidateFeedback.nextDifficulty}`,
            );
            window.setTimeout(() => this.levelBanner.set(''), 5500);
          }

          if (res.finished) {
            this.cleanupAndGoToReport(sess.id);
          } else if (res.aiMessage) {
            void this.playQuestionAndListen(res.aiMessage.content);
          }
        },
        error: (err) => {
          this.submitting.set(false);
          this.thinking.set(false);
          this.error.set(err?.error?.message || 'Failed to submit answer.');
        },
      });
  }

  endInterviewEarly() {
    const sess = this.session();
    if (!sess) return;

    this.clearCountdown();
    this.speech.stopListening();
    this.speech.stopSpeaking();
    this.submitting.set(true);
    this.thinking.set(true);

    this.api.finishInterview(sess.id, this.elapsedSeconds()).subscribe({
      next: () => {
        this.submitting.set(false);
        this.thinking.set(false);
        this.cleanupAndGoToReport(sess.id);
      },
      error: (err) => {
        this.submitting.set(false);
        this.thinking.set(false);
        this.error.set(err?.error?.message || 'Failed to finalize interview report.');
      },
    });
  }

  private async playQuestionAndListen(questionText: string) {
    this.clearCountdown();
    this.answerText = '';
    this.speech.resetTranscript();
    await this.speech.speak(questionText);

    const sess = this.session();
    if (
      sess?.status === 'in_progress' &&
      !this.micMutedByUser &&
      this.micEnabled() &&
      this.speech.sttSupported &&
      !this.submitting()
    ) {
      this.voiceAnalyzer.startTurn();
      this.speech.startListening('');
    }
  }

  private startSilenceMonitor() {
    if (this.silenceHandle !== null) return;
    this.silenceHandle = window.setInterval(() => {
      if (
        !this.autoSubmitEnabled() ||
        !this.speech.isListening() ||
        this.speech.isSpeaking() ||
        this.submitting()
      ) {
        this.clearCountdown();
        return;
      }

      const lastAt = this.speech.lastSpeechActivityAt();
      const text = this.answerText.trim();
      if (!lastAt || text.length < 4) {
        this.clearCountdown();
        return;
      }

      const totalDelayMs = Math.max(
        COUNTDOWN_SHOW_AFTER_MS + 500,
        this.silenceDelayMs(),
      );
      const elapsed = Date.now() - lastAt;
      if (elapsed < COUNTDOWN_SHOW_AFTER_MS) {
        this.clearCountdown();
        return;
      }

      if (elapsed >= totalDelayMs) {
        this.submitCurrentAnswer();
        return;
      }

      const remaining = Math.max(0.1, (totalDelayMs - elapsed) / 1000);
      const pct = Math.min(
        100,
        Math.round(
          ((elapsed - COUNTDOWN_SHOW_AFTER_MS) /
            (totalDelayMs - COUNTDOWN_SHOW_AFTER_MS)) *
            100,
        ),
      );
      this.autoSubmitCountdownSec.set(remaining.toFixed(1));
      this.autoSubmitProgressPct.set(pct);
    }, 180);
  }

  private stopSilenceMonitor() {
    if (this.silenceHandle !== null) {
      window.clearInterval(this.silenceHandle);
      this.silenceHandle = null;
    }
    this.clearCountdown();
  }

  private clearCountdown() {
    this.autoSubmitCountdownSec.set(null);
    this.autoSubmitProgressPct.set(0);
  }

  private cleanupAndGoToReport(sessionId: string) {
    this.stopTimer();
    this.stopSilenceMonitor();
    this.stopCamera();
    this.stopScreenShare();
    void this.router.navigate(['/report', sessionId]);
  }

  private captureScreenSnapshot(): string | undefined {
    if (!this.screenActive()) return undefined;
    const video = this.screenEl?.nativeElement;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      return undefined;
    }

    const maxWidth = 960;
    const scale = Math.min(1, maxWidth / video.videoWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.65);
  }

  private startTimer() {
    if (this.timerHandle !== null) return;
    this.timerHandle = window.setInterval(() => {
      this.elapsedSeconds.update((v) => v + 1);
    }, 1000);
  }

  private stopTimer() {
    if (this.timerHandle !== null) {
      window.clearInterval(this.timerHandle);
      this.timerHandle = null;
    }
  }
}
