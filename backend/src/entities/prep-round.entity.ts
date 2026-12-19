import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { PrepSeries } from './prep-series.entity.js';
import {
  type InterviewType,
  type StartingDifficultyLevel,
} from './interview-session.entity.js';

export type PrepRoundStatus = 'pending' | 'in_progress' | 'completed';

@Entity('prep_rounds')
export class PrepRound {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  seriesId: string;

  @ManyToOne(() => PrepSeries, (series) => series.rounds, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'seriesId' })
  series: Relation<PrepSeries>;

  @Column({ type: 'int' })
  roundNumber: number;

  @Column({ type: 'varchar', length: 180 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  focusTopics: string[];

  @Column({ type: 'varchar', length: 24, default: 'Intermediate' })
  recommendedDifficulty: StartingDifficultyLevel;

  @Column({ type: 'varchar', length: 24, default: 'mixed' })
  roundType: InterviewType;

  @Column({ type: 'int', default: 5 })
  questionCount: number;

  @Column({ type: 'varchar', length: 24, default: 'pending' })
  status: PrepRoundStatus;

  @Column('uuid', { nullable: true })
  interviewSessionId?: string | null;

  @Column({ type: 'int', nullable: true })
  score?: number | null;

  @Column({ type: 'int', nullable: true })
  adaptedFromRound?: number | null;

  @Column({ type: 'text', nullable: true })
  adaptationReason?: string | null;

  @CreateDateColumn()
  createdAt: Date;
}
