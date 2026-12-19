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
import { JobProfile } from './job-profile.entity.js';
import { Resume } from './resume.entity.js';
import { PrepRound } from './prep-round.entity.js';

@Entity('prep_series')
export class PrepSeries {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: Relation<User>;

  @Column('uuid')
  jobProfileId: string;

  @ManyToOne(() => JobProfile, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'jobProfileId' })
  jobProfile: Relation<JobProfile>;

  @Column('uuid', { nullable: true })
  resumeId?: string | null;

  @ManyToOne(() => Resume, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'resumeId' })
  resume?: Relation<Resume | null>;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text' })
  summary: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  focusAreas: string[];

  @Column({ default: true })
  isActive: boolean;

  @OneToMany(() => PrepRound, (round) => round.series)
  rounds: Relation<PrepRound[]>;

  @CreateDateColumn()
  createdAt: Date;
}
