/* connect the dependencies of the module and export them for other modules to use */
import { Module } from '@nestjs/common';

import { DatabaseModule } from '../../infrastructure/database/database.module.js';

import { GoogleOidcClient } from './infrastructure/google-oidc/google-oidc.client';

import {
  OidcTransactionsRepository,
} from './domain/repositories/oidc-transactions.repository.js';

import {
  KyselyOidcTransactionsRepository,
} from './persistence/kysely-oidc-transactions.repository.js';

@Module({
  imports: [DatabaseModule],

  providers: [
    GoogleOidcClient,

    // Registers the implementation that uses PostgreSQL and Kysely.
    KyselyOidcTransactionsRepository,

    // When a class requests the abstract contract,
    // NestJS will provide the Kysely implementation.
    {
      provide: OidcTransactionsRepository,
      useExisting: KyselyOidcTransactionsRepository,
    },
  ],

  exports: [
    GoogleOidcClient,
    OidcTransactionsRepository,
  ],
})
export class IdentityModule {}

