import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('job_profiles')
export class JobProfile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true, length: 120 })
  slug: string;

  @Column({ length: 160 })
  title: string;

  @Column({ length: 80 })
  category: string;

  @Column({ length: 40 })
  level: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  focusAreas: string[];

  @Column({ default: true })
  isDefault: boolean;

  @CreateDateColumn()
  createdAt: Date;
}
