/* connect the dependencies of the module and export them for other modules to use */
import { Module } from '@nestjs/common';

import { DatabaseModule } from '../../infrastructure/database/database.module';
import { PrivacyModule } from '../privacy/privacy.module';

import { GoogleOidcClient } from './infrastructure/google-oidc/google-oidc.client';
import {
  OidcTransactionsRepository,
} from './domain/repositories/oidc-transactions.repository';
import {
  KyselyOidcTransactionsRepository,
} from './persistence/kysely-oidc-transactions.repository';
import { GoogleOidcAuthService } from './domain/services/google-oidc-auth.service';
import { GoogleAuthController } from './transport/http/controllers/google-auth.controller';

import { UsersRepository } from './domain/repositories/users.repository';
import { KyselyUsersRepository } from './persistence/kysely-users.repository';
import { UserIdentityService } from './domain/services/user-identity.service';

import { RolesRepository } from './domain/repositories/roles.repository';
import { KyselyRolesRepository } from './persistence/kysely-roles.repository';

import { SessionsRepository } from './domain/repositories/sessions.repository';
import { KyselySessionsRepository } from './persistence/kysely-sessions.repository';
import { SessionService } from './domain/services/session.service';
import { SessionAuthGuard } from './transport/http/guards/session-auth.guard';
import { SessionController } from './transport/http/controllers/session.controller';
import { ManagedUsersController } from './transport/http/controllers/managed-users.controller';
import { ManagedUsersRepository } from './persistence/managed-users.repository';
import { ManagedUsersService } from './domain/services/managed-users.service';

import { APP_GUARD } from '@nestjs/core';
import { CsrfGuard } from './transport/http/guards/csrf.guard';
import { BookingAccessGuard, InstitutionalAccessGuard, InstructorAccessGuard, StudentAccessGuard } from './transport/student-access.guard';

@Module({
  imports: [DatabaseModule, PrivacyModule],
  // Only modules, the services can't be imported
  // Isn't transitive, so the modules that import IdentityModule won't have access to DatabaseModule

  // Register HTTP controllers exposed by the identity module.
  controllers: [GoogleAuthController, SessionController, ManagedUsersController],

  // Register the providers that are part of the identity module.
  providers: [  // No one outside of Identity can see it
    ManagedUsersRepository,
    ManagedUsersService,
    GoogleOidcClient, // Generate the authorization URL and the OIDC security values.
    GoogleOidcAuthService, // Orchestrate the login process and save the transaction in the database.
    SessionService, // Manage application session lifecycle
    UserIdentityService, // Resolve Google identities into AgendaLab users.
    SessionAuthGuard, // Validate the application session and attach the authenticated identity to the request.
    CsrfGuard,
    StudentAccessGuard,
    BookingAccessGuard,
    InstructorAccessGuard,
    InstitutionalAccessGuard,
    // Global CSRF protection.
    {
      provide: APP_GUARD,
      useExisting: CsrfGuard,
    },
    // Applies the session authentication guard globally.
    {
      provide: APP_GUARD,
      useExisting: SessionAuthGuard,
    },

    // Registers the implementation that uses PostgreSQL and Kysely.
    KyselyOidcTransactionsRepository,

    // When a class requests the abstract contract,
    // NestJS will provide the Kysely implementation.
    {
      provide: OidcTransactionsRepository, // The database contract that were imported
      useExisting: KyselyOidcTransactionsRepository, // give the kysely implementation when someone asks for the abstract (Oidc...)contract
    },

    {
      provide: UsersRepository, // Abstrac class that defines the contract for user data operations
      useClass: KyselyUsersRepository, // The concrete implementation class that uses Kysely and PostgreSQL
    },
    {
      provide: RolesRepository, // Abstract class that defines the contract for role data operations
      useClass: KyselyRolesRepository, // The concrete implementation class that uses Kysely and PostgreSQL
    },
    {
      provide: SessionsRepository, // Abstract class that defines the contract for session data operations
      useClass: KyselySessionsRepository, // The concrete implementation class that uses Kysely and PostgreSQL
    },
  ],

  exports: [ // Providers that someone outside of Identity can use
    GoogleOidcClient,
    OidcTransactionsRepository,
    GoogleOidcAuthService,
    SessionAuthGuard,
    StudentAccessGuard,
    BookingAccessGuard,
    InstructorAccessGuard,
    InstitutionalAccessGuard,
    UserIdentityService,
    RolesRepository,
    PrivacyModule,
  ],
})
export class IdentityModule {}
