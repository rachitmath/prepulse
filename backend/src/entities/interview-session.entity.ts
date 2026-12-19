import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { User } from './user.entity.js';
import { Resume } from './resume.entity.js';
import { JobProfile } from './job-profile.entity.js';
import { InterviewMessage } from './interview-message.entity.js';

export type InterviewStatus = 'created' | 'in_progress' | 'completed';
export type DifficultyLevel = 'Beginner' | 'Intermediate' | 'Professional' | 'Expert';
export type StartingDifficultyLevel = 'Beginner' | 'Intermediate' | 'Professional';
export type InterviewType = 'technical' | 'behavioral' | 'mixed';

export interface CategoryScores {
  technicalDepth: number;
  communication: number;
  problemSolving: number;
  roleFit: number;
}

export interface StudyTopic {
  topic: string;
  priority: 'high' | 'medium' | 'low';
  reason: string;
  actionPlan: string;
}

@Entity('interview_sessions')
export class InterviewSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, (user) => user.interviews, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: Relation<User>;

  @Column('uuid', { nullable: true })
  resumeId?: string | null;

  @ManyToOne(() => Resume, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'resumeId' })
  resume?: Relation<Resume | null>;

  @Column('uuid')
  jobProfileId: string;

  @ManyToOne(() => JobProfile, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'jobProfileId' })
  jobProfile: Relation<JobProfile>;

  @Column({ type: 'varchar', length: 30, default: 'created' })
  status: InterviewStatus;

  @Column({ type: 'varchar', length: 20, default: 'mock' })
  aiProviderMode: 'gemini' | 'mock';

  @Column({ type: 'varchar', length: 24, default: 'Intermediate' })
  startingDifficulty: StartingDifficultyLevel;

  @Column({ type: 'varchar', length: 24, default: 'Intermediate' })
  currentDifficulty: DifficultyLevel;

  @Column({ type: 'varchar', length: 24, default: 'mixed' })
  interviewType: InterviewType;

  @Column({ type: 'int', nullable: true })
  averageConfidence?: number | null;

  @Column('uuid', { nullable: true })
  prepRoundId?: string | null;

  @Column({ type: 'jsonb', nullable: true })
  customFocusTopics?: string[] | null;

  @Column({ type: 'int', default: 0 })
  durationSeconds: number;

  @Column({ default: false })
  cameraEnabled: boolean;

  @Column({ default: false })
  screenShareEnabled: boolean;

  @Column({ type: 'int', default: 5 })
  totalQuestions: number;

  @Column({ type: 'int', default: 0 })
  currentQuestionIndex: number;

  @Column({ type: 'int', nullable: true })
  overallScore?: number | null;

  @Column({ type: 'jsonb', nullable: true })
  categoryScores?: CategoryScores | null;

  @Column({ type: 'text', nullable: true })
  summaryFeedback?: string | null;

  @Column({ type: 'jsonb', nullable: true })
  strengths?: string[] | null;

  @Column({ type: 'jsonb', nullable: true })
  topicsToPrepare?: StudyTopic[] | null;

  @Column({ type: 'timestamptz', nullable: true })
  startedAt?: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  completedAt?: Date | null;

  @OneToMany(() => InterviewMessage, (message) => message.session)
  messages: Relation<InterviewMessage[]>;

  @CreateDateColumn()
  createdAt: Date;
}
