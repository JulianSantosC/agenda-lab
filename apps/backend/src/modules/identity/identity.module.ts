
import { Module } from '@nestjs/common';

import { DatabaseModule } from '../../infrastructure/database/database.module';
import {GoogleOidcClient} from './infraestructure/google-oidc/google-oidc.client';

@Module({
    imports: [DatabaseModule],
    providers: [GoogleOidcClient],
    exports: [GoogleOidcClient],
})
export class IdentityModule {}

