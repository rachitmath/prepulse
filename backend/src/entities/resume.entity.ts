import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { User } from './user.entity.js';

export interface ParsedResumeSummary {
  skills: string[];
  experienceLevel: string;
  highlights: string[];
  education: string[];
}

@Entity('resumes')
export class Resume {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, (user) => user.resumes, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: Relation<User>;

  @Column({ length: 255 })
  fileName: string;

  @Column({ length: 120 })
  mimeType: string;

  @Column({ type: 'int', default: 0 })
  fileSize: number;

  @Column({ type: 'text' })
  extractedText: string;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  parsedSummary: ParsedResumeSummary;

  @CreateDateColumn()
  createdAt: Date;
}
