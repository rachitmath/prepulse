import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PDFParse } from 'pdf-parse';
import mammoth from 'mammoth';
import { Resume } from '../entities/resume.entity.js';
import { AiService } from '../ai/ai.service.js';

export interface UploadedResumeFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

@Injectable()
export class ResumesService {
  constructor(
    @InjectRepository(Resume)
    private readonly resumesRepo: Repository<Resume>,
    private readonly aiService: AiService,
  ) {}

  async uploadOrPaste(
    userId: string,
    file?: UploadedResumeFile,
    rawText?: string,
    customTitle?: string,
  ) {
    let extractedText = '';
    let fileName = customTitle?.trim() || 'Pasted Resume.txt';
    let mimeType = 'text/plain';
    let fileSize = 0;

    if (file) {
      fileName = file.originalname;
      mimeType = file.mimetype || 'application/octet-stream';
      fileSize = file.size;
      extractedText = await this.extractTextFromFile(file);
    } else if (rawText?.trim()) {
      extractedText = rawText.trim();
      fileSize = Buffer.byteLength(extractedText, 'utf8');
    } else {
      throw new BadRequestException(
        'Please upload a resume file (PDF, DOCX, TXT) or paste resume text.',
      );
    }

    const cleaned = extractedText.replace(/\0/g, '').trim();
    if (cleaned.length < 20) {
      throw new BadRequestException(
        'Could not extract enough readable text from the resume.',
      );
    }

    const parsedSummary = await this.aiService.analyzeResume(cleaned);

    const resume = this.resumesRepo.create({
      userId,
      fileName,
      mimeType,
      fileSize,
      extractedText: cleaned.slice(0, 40000),
      parsedSummary,
    });

    return this.resumesRepo.save(resume);
  }

  findAllByUser(userId: string) {
    return this.resumesRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      select: {
        id: true,
        userId: true,
        fileName: true,
        mimeType: true,
        fileSize: true,
        parsedSummary: true,
        createdAt: true,
      },
    });
  }

  async findOneForUser(id: string, userId: string) {
    const resume = await this.resumesRepo.findOne({ where: { id, userId } });
    if (!resume) {
      throw new NotFoundException('Resume not found');
    }
    return resume;
  }

  async remove(id: string, userId: string) {
    const resume = await this.findOneForUser(id, userId);
    await this.resumesRepo.remove(resume);
    return { deleted: true, id };
  }

  private async extractTextFromFile(file: UploadedResumeFile): Promise<string> {
    const lowerName = file.originalname.toLowerCase();

    if (file.mimetype === 'application/pdf' || lowerName.endsWith('.pdf')) {
      const parser = new PDFParse({ data: file.buffer });
      try {
        const result = await parser.getText();
        return result.text || '';
      } finally {
        await parser.destroy();
      }
    }

    if (
      file.mimetype ===
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      lowerName.endsWith('.docx')
    ) {
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      return result.value || '';
    }

    if (
      file.mimetype.startsWith('text/') ||
      lowerName.endsWith('.txt') ||
      lowerName.endsWith('.md')
    ) {
      return file.buffer.toString('utf8');
    }

    throw new BadRequestException(
      'Unsupported file format. Please upload a PDF, DOCX, TXT, or MD resume.',
    );
  }
}
