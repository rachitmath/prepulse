import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Resume } from './resume.entity.js';
import { InterviewSession } from './interview-session.entity.js';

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
  targetRole?: string;

  @OneToMany(() => Resume, (resume) => resume.user)
  resumes: Relation<Resume[]>;

  @OneToMany(() => InterviewSession, (session) => session.user)
  interviews: Relation<InterviewSession[]>;

  @CreateDateColumn()
  createdAt: Date;
}
