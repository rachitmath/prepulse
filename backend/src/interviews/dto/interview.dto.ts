import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  MinLength,
} from 'class-validator';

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
}

export class FinishInterviewDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  durationSeconds?: number;
}
