import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JobProfile } from '../entities/job-profile.entity.js';
import { CreateJobProfileDto } from './dto/create-job-profile.dto.js';

const DEFAULT_JOB_PROFILES: Array<Omit<JobProfile, 'id' | 'createdAt'>> = [
  {
    slug: 'fullstack-angular-nestjs',
    title: 'Full-Stack Engineer (Angular & NestJS)',
    category: 'Engineering',
    level: 'Mid-Level / Senior',
    description:
      'End-to-end web architecture covering TypeScript, Angular reactive UIs, NestJS APIs, PostgreSQL modeling, and auth.',
    focusAreas: [
      'Angular Signals & RxJS',
      'NestJS Modular Architecture',
      'PostgreSQL Query Optimization',
      'REST API & Auth Security',
      'System Scalability',
    ],
    isDefault: true,
  },
  {
    slug: 'senior-backend-nodejs',
    title: 'Senior Backend Engineer (Node.js / NestJS)',
    category: 'Backend',
    level: 'Senior',
    description:
      'Distributed backend design, database indexing, caching, concurrency, reliability, and API performance.',
    focusAreas: [
      'Database Indexing & Transactions',
      'Caching & Rate Limiting',
      'Event-Driven Architecture',
      'Error Handling & Observability',
      'Security & Authentication',
    ],
    isDefault: true,
  },
  {
    slug: 'frontend-angular-ts',
    title: 'Frontend Engineer (Angular & TypeScript)',
    category: 'Frontend',
    level: 'Mid-Level',
    description:
      'Modern Angular architecture, state management, change detection, accessibility, performance, and browser APIs.',
    focusAreas: [
      'Component Architecture & Signals',
      'RxJS Operators & Async State',
      'WebRTC / Media Capture APIs',
      'Core Web Vitals & Performance',
      'Testing & Accessibility',
    ],
    isDefault: true,
  },
  {
    slug: 'system-design-architect',
    title: 'System Design & Distributed Systems',
    category: 'Architecture',
    level: 'Staff / Senior',
    description:
      'High-scale architecture interviews covering load balancing, partitioning, consistency tradeoffs, and streaming.',
    focusAreas: [
      'Horizontal Scaling & Sharding',
      'Caching & CDN Strategies',
      'Message Queues & Backpressure',
      'CAP Theorem & Consistency',
      'Real-time Streaming & WebSockets',
    ],
    isDefault: true,
  },
  {
    slug: 'ai-llm-engineer',
    title: 'AI / LLM Application Engineer',
    category: 'AI & ML',
    level: 'Mid-Level / Senior',
    description:
      'Building reliable AI products with prompt engineering, structured outputs, RAG pipelines, evaluation, and latency tuning.',
    focusAreas: [
      'LLM Prompt & Schema Design',
      'RAG & Vector Retrieval',
      'Multimodal Context (Audio/Vision)',
      'AI Evaluation & Guardrails',
      'Cost & Latency Optimization',
    ],
    isDefault: true,
  },
  {
    slug: 'cloud-devops-engineer',
    title: 'Cloud & DevOps Engineer',
    category: 'Infrastructure',
    level: 'Senior',
    description:
      'Container orchestration, CI/CD pipelines, infrastructure as code, incident response, and zero-downtime deployments.',
    focusAreas: [
      'Docker & Kubernetes',
      'CI/CD Automation',
      'PostgreSQL High Availability',
      'Monitoring & Incident Response',
      'Cloud Security & IAM',
    ],
    isDefault: true,
  },
  {
    slug: 'data-scientist-ml',
    title: 'Data Scientist & ML Engineer',
    category: 'Data',
    level: 'Mid-Level',
    description:
      'Statistical modeling, feature engineering, experiment design, model deployment, and SQL analytics.',
    focusAreas: [
      'Feature Engineering & Validation',
      'A/B Testing & Experimentation',
      'Model Evaluation Metrics',
      'SQL & Data Pipelines',
      'MLOps & Drift Monitoring',
    ],
    isDefault: true,
  },
  {
    slug: 'technical-product-manager',
    title: 'Technical Product Manager (SaaS)',
    category: 'Product',
    level: 'Mid-Level / Senior',
    description:
      'Product strategy, prioritization frameworks, SaaS metrics, technical tradeoffs, and cross-functional execution.',
    focusAreas: [
      'Product Sense & User Discovery',
      'SaaS Metrics (Retention, ARR, Funnel)',
      'Roadmap Prioritization',
      'Engineering Tradeoffs',
      'Go-to-Market Execution',
    ],
    isDefault: true,
  },
];

@Injectable()
export class JobProfilesService implements OnModuleInit {
  private readonly logger = new Logger(JobProfilesService.name);

  constructor(
    @InjectRepository(JobProfile)
    private readonly repo: Repository<JobProfile>,
  ) {}

  async onModuleInit() {
    try {
      await this.seedDefaults();
    } catch (err) {
      this.logger.warn(`Could not seed default job profiles on startup: ${String(err)}`);
    }
  }

  async seedDefaults() {
    for (const profile of DEFAULT_JOB_PROFILES) {
      const exists = await this.repo.findOne({ where: { slug: profile.slug } });
      if (!exists) {
        await this.repo.save(this.repo.create(profile));
      }
    }
  }

  findAll() {
    return this.repo.find({
      order: { isDefault: 'DESC', createdAt: 'ASC' },
    });
  }

  async findOne(id: string) {
    const profile = await this.repo.findOne({ where: { id } });
    if (!profile) {
      throw new NotFoundException('Job profile not found');
    }
    return profile;
  }

  async create(dto: CreateJobProfileDto) {
    const baseSlug = dto.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const slug = `${baseSlug}-${Date.now().toString(36)}`;
    const entity = this.repo.create({
      slug,
      title: dto.title.trim(),
      category: dto.category.trim(),
      level: dto.level.trim(),
      description: dto.description.trim(),
      focusAreas: dto.focusAreas.map((f) => f.trim()).filter(Boolean),
      isDefault: false,
    });
    return this.repo.save(entity);
  }
}
