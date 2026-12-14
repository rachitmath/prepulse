import { ArrayMinSize, IsArray, IsString, MinLength } from 'class-validator';

export class CreateJobProfileDto {
  @IsString()
  @MinLength(3)
  title: string;

  @IsString()
  @MinLength(2)
  category: string;

  @IsString()
  @MinLength(2)
  level: string;

  @IsString()
  @MinLength(10)
  description: string;

  @IsArray()
  @ArrayMinSize(2)
  @IsString({ each: true })
  focusAreas: string[];
}
