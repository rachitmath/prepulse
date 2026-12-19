import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { User } from '../entities/user.entity.js';
import { LoginDto, RegisterDto } from './dto/auth.dto.js';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepo: Repository<User>,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.usersRepo.findOne({ where: { email } });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = this.usersRepo.create({
      fullName: dto.fullName.trim(),
      email,
      passwordHash,
      targetRole: dto.targetRole?.trim() || undefined,
    });
    const saved = await this.usersRepo.save(user);
    return this.buildAuthResponse(saved);
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.usersRepo.findOne({ where: { email } });
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.buildAuthResponse(user);
  }

  async getProfile(userId: string) {
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    return this.sanitizeUser(user);
  }

  private buildAuthResponse(user: User) {
    const payload = {
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
    };
    const accessToken = this.jwtService.sign(payload);
    return {
      accessToken,
      user: this.sanitizeUser(user),
    };
  }

  sanitizeUser(user: User) {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      currentRole: user.currentRole ?? null,
      targetRole: user.targetRole ?? null,
      targetJobProfileId: user.targetJobProfileId ?? null,
      experienceYears: user.experienceYears ?? null,
      preferredDifficulty: user.preferredDifficulty ?? 'Intermediate',
      primaryResumeId: user.primaryResumeId ?? null,
      focusImprovementAreas: user.focusImprovementAreas ?? [],
      transferableSkills: user.transferableSkills ?? [],
      skillGapSummary: user.skillGapSummary ?? null,
      profileCompleted: Boolean(user.profileCompleted),
      createdAt: user.createdAt,
    };
  }
}
