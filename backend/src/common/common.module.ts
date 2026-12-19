import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../entities/user.entity.js';
import { QuotaService } from './quota.service.js';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([User])],
  providers: [QuotaService],
  exports: [QuotaService],
})
export class CommonModule {}
