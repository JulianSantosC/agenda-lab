import { Module } from '@nestjs/common';

import { DatabaseModule } from '../../infrastructure/database/database.module';
import { IdentityModule } from '../identity/identity.module';
import { LaboratoryRepository } from './domain/repositories/laboratory.repository';
import { GetLaboratoryUseCase } from './domain/use-cases/get-laboratory.use-case';
import { KyselyLaboratoryRepository } from './persistence/kysely-laboratory.repository';
import { LaboratoryController } from './transport/http/controllers/laboratory.controller';

@Module({
  imports: [DatabaseModule, IdentityModule],
  controllers: [LaboratoryController],
  providers: [
    GetLaboratoryUseCase,
    {
      provide: LaboratoryRepository, // This is the interface which the user request
      useClass: KyselyLaboratoryRepository, // Nest gives this class when the user request "LaboratoryRepository"
    },
  ],
})
export class LaboratoryModule {}