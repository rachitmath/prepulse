import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Resume } from './resume.entity.js';
import {
  InterviewSession,
  type StartingDifficultyLevel,
} from './interview-session.entity.js';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 120 })
  fullName: string;

  @Column({ unique: true, length: 180 })
  email: string;

  @Column()
  passwordHash: string;

  @Column({ type: 'varchar', nullable: true, length: 120 })
  currentRole?: string | null;

  @Column({ type: 'varchar', nullable: true, length: 120 })
  targetRole?: string | null;

  @Column('uuid', { nullable: true })
  targetJobProfileId?: string | null;

  @Column({ type: 'int', nullable: true })
  experienceYears?: number | null;

  @Column({ type: 'varchar', length: 24, default: 'Intermediate' })
  preferredDifficulty: StartingDifficultyLevel;

  @Column('uuid', { nullable: true })
  primaryResumeId?: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  focusImprovementAreas: string[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  transferableSkills: string[];

  @Column({ type: 'text', nullable: true })
  skillGapSummary?: string | null;

  @Column({ default: false })
  profileCompleted: boolean;

  @Column({ type: 'int', default: 0 })
  dailyInterviewsUsed: number;

  @Column({ type: 'int', default: 0 })
  dailyAiTurnsUsed: number;

  @Column({ type: 'varchar', nullable: true, length: 16 })
  quotaResetDate?: string | null;

  @OneToMany(() => Resume, (resume) => resume.user)
  resumes: Relation<Resume[]>;

  @OneToMany(() => InterviewSession, (session) => session.user)
  interviews: Relation<InterviewSession[]>;

  @CreateDateColumn()
  createdAt: Date;
}
