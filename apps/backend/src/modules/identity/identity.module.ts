/* connect the dependencies of the module and export them for other modules to use */
import { Module } from '@nestjs/common';

import { DatabaseModule } from '../../infrastructure/database/database.module';

import { GoogleOidcClient } from './infrastructure/google-oidc/google-oidc.client';

import {
  OidcTransactionsRepository,
} from './domain/repositories/oidc-transactions.repository';

import {
  KyselyOidcTransactionsRepository,
} from './persistence/kysely-oidc-transactions.repository';

import { GoogleOidcAuthService } from './domain/use-cases/google-oidc-auth.service';

import { GoogleAuthController } from './transport/http/controllers/google-auth.controller';

@Module({
  imports: [DatabaseModule], // Bring functionalities from the DatabaseModule to this module
  // Only modules, the services can't be imported
  // Isn't transitive, so the modules that import IdentityModule won't have access to DatabaseModule

  // Register HTTP controllers exposed by the identity module.
  controllers: [GoogleAuthController],

  // Register the providers that are part of the identity module.
  providers: [  // No one outside of Identity can see it
    GoogleOidcClient, // Generate the authorization URL and the OIDC security values.
    GoogleOidcAuthService, // Orchestrate the login process and save the transaction in the database.

    // Registers the implementation that uses PostgreSQL and Kysely.
    KyselyOidcTransactionsRepository,

    // When a class requests the abstract contract,
    // NestJS will provide the Kysely implementation.
    {
      provide: OidcTransactionsRepository, // The database contract that were imported
      useExisting: KyselyOidcTransactionsRepository, // give the kysely implementation when someone asks for the abstract (Oidc...)contract
    },
  ],

  exports: [ // Providers that someone outside of Identity can use
    GoogleOidcClient,
    OidcTransactionsRepository,
    GoogleOidcAuthService
  ],
})
export class IdentityModule {}

