import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import {
  DeliveryMetrics,
  DifficultyLevel,
  HealthResponse,
  InterviewMessage,
  InterviewSession,
  InterviewType,
  JobProfile,
  PrepRound,
  ProfileOverviewResponse,
  Resume,
  SkillGapAnalysis,
  StartingDifficultyLevel,
} from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  health() {
    return this.http.get<HealthResponse>('/api/health');
  }

  getJobProfiles() {
    return this.http.get<JobProfile[]>('/api/job-profiles');
  }

  createJobProfile(payload: {
    title: string;
    category: string;
    level: string;
    description: string;
    focusAreas: string[];
  }) {
    return this.http.post<JobProfile>('/api/job-profiles', payload);
  }

  getResumes() {
    return this.http.get<Resume[]>('/api/resumes');
  }

  uploadResumeFile(file: File) {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<Resume>('/api/resumes/upload', formData);
  }

  uploadResumeText(rawText: string, title?: string) {
    return this.http.post<Resume>('/api/resumes/upload', { rawText, title });
  }

  deleteResume(id: string) {
    return this.http.delete<{ deleted: boolean; id: string }>(`/api/resumes/${id}`);
  }

  getInterviews() {
    return this.http.get<InterviewSession[]>('/api/interviews');
  }

  createInterview(payload: {
    jobProfileId: string;
    resumeId?: string;
    totalQuestions?: number;
    startingDifficulty?: StartingDifficultyLevel;
    interviewType?: InterviewType;
  }) {
    return this.http.post<InterviewSession>('/api/interviews', payload);
  }

  getInterview(id: string) {
    return this.http.get<InterviewSession>(`/api/interviews/${id}`);
  }

  startInterview(
    id: string,
    payload: { cameraEnabled: boolean; screenShareEnabled: boolean },
  ) {
    return this.http.post<{
      session: InterviewSession;
      aiMessage: InterviewMessage | null;
    }>(`/api/interviews/${id}/start`, payload);
  }

  submitAnswer(
    id: string,
    payload: {
      answer: string;
      screenSnapshotBase64?: string;
      cameraEnabled: boolean;
      screenShareEnabled: boolean;
      durationSeconds: number;
      deliveryMetrics?: DeliveryMetrics;
    },
  ) {
    return this.http.post<{
      finished: boolean;
      aiMessage: InterviewMessage | null;
      candidateFeedback: {
        answerScore: number;
        confidenceScore: number;
        evaluationNote: string;
        difficultyDirection: 'up' | 'down' | 'same';
        nextDifficulty: DifficultyLevel;
      };
      session: InterviewSession;
    }>(`/api/interviews/${id}/respond`, payload);
  }

  finishInterview(id: string, durationSeconds: number) {
    return this.http.post<InterviewSession>(`/api/interviews/${id}/finish`, {
      durationSeconds,
    });
  }

  getProfileOverview() {
    return this.http.get<ProfileOverviewResponse>('/api/profile');
  }

  analyzeSkillGaps(payload: {
    currentRole: string;
    targetJobProfileId: string;
    resumeId?: string;
    experienceYears?: number;
  }) {
    return this.http.post<SkillGapAnalysis>('/api/profile/analyze-gaps', payload);
  }

  saveProfile(payload: {
    fullName?: string;
    currentRole: string;
    targetJobProfileId: string;
    experienceYears?: number;
    preferredDifficulty?: StartingDifficultyLevel;
    primaryResumeId?: string;
    focusImprovementAreas: string[];
    transferableSkills?: string[];
    skillGapSummary?: string;
  }) {
    return this.http.put<ProfileOverviewResponse>('/api/profile', payload);
  }

  regeneratePrepSeries() {
    return this.http.post<ProfileOverviewResponse>(
      '/api/profile/series/regenerate',
      {},
    );
  }

  startPrepRound(roundId: string) {
    return this.http.post<{ session: InterviewSession; round: PrepRound }>(
      `/api/profile/series/rounds/${roundId}/start`,
      {},
    );
  }
}
