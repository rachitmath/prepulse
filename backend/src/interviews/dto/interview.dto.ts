import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class DeliveryMetricsDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  wpm?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  energyScore?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  fluencyScore?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  hedgingCount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  acousticConfidence?: number;
}

export class CreateInterviewDto {
  @IsUUID()
  jobProfileId: string;

  @IsOptional()
  @IsUUID()
  resumeId?: string;

  @IsOptional()
  @IsInt()
  @Min(3)
  @Max(10)
  totalQuestions?: number;

  @IsOptional()
  @IsIn(['Beginner', 'Intermediate', 'Professional'])
  startingDifficulty?: 'Beginner' | 'Intermediate' | 'Professional';

  @IsOptional()
  @IsIn(['technical', 'behavioral', 'mixed'])
  interviewType?: 'technical' | 'behavioral' | 'mixed';
}

export class StartInterviewDto {
  @IsOptional()
  @IsBoolean()
  cameraEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  screenShareEnabled?: boolean;
}

export class SubmitAnswerDto {
  @IsString()
  @MinLength(2)
  answer: string;

  @IsOptional()
  @IsString()
  screenSnapshotBase64?: string;

  @IsOptional()
  @IsBoolean()
  cameraEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  screenShareEnabled?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  durationSeconds?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => DeliveryMetricsDto)
  deliveryMetrics?: DeliveryMetricsDto;
}

export class FinishInterviewDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  durationSeconds?: number;
}
