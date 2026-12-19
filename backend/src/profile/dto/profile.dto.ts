import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  MinLength,
} from 'class-validator';

export class AnalyzeGapsDto {
  @IsString()
  @MinLength(2)
  currentRole: string;

  @IsUUID()
  targetJobProfileId: string;

  @IsOptional()
  @IsUUID()
  resumeId?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(50)
  experienceYears?: number;
}

export class SaveProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  fullName?: string;

  @IsString()
  @MinLength(2)
  currentRole: string;

  @IsUUID()
  targetJobProfileId: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(50)
  experienceYears?: number;

  @IsOptional()
  @IsIn(['Beginner', 'Intermediate', 'Professional'])
  preferredDifficulty?: 'Beginner' | 'Intermediate' | 'Professional';

  @IsOptional()
  @IsUUID()
  primaryResumeId?: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  focusImprovementAreas: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  transferableSkills?: string[];

  @IsOptional()
  @IsString()
  skillGapSummary?: string;
}
