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

import { GoogleOidcAuthService } from './domain/use-cases/google-oidc-auth.service.js';

@Module({
  imports: [DatabaseModule],

  providers: [
    GoogleOidcClient, // Generate the authorization URL and the OIDC security values.
    GoogleOidcAuthService, // Orchestrate the login process and save the transaction in the database.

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

