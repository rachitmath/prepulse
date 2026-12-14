import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { InterviewSession } from './interview-session.entity.js';

@Entity('interview_messages')
export class InterviewMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  sessionId: string;

  @ManyToOne(() => InterviewSession, (session) => session.messages, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'sessionId' })
  session: Relation<InterviewSession>;

  @Column({ type: 'varchar', length: 20 })
  role: 'ai' | 'candidate';

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'varchar', length: 140, nullable: true })
  questionTopic?: string | null;

  @Column({ type: 'int', default: 0 })
  turnIndex: number;

  @Column({ default: false })
  hadScreenContext: boolean;

  @Column({ default: false })
  hadVideoContext: boolean;

  @Column({ type: 'text', nullable: true })
  evaluationNote?: string | null;

  @Column({ type: 'int', nullable: true })
  answerScore?: number | null;

  @CreateDateColumn()
  createdAt: Date;
}
