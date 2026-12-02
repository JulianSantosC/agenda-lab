
import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';

import { DatabaseService } from '../../../infrastructure/database/database.service.js';

import {
  OidcTransactionsRepository,
  type CreateOidcTransaction,
  type ConsumedOidcTransaction,
} from '../domain/repositories/oidc-transactions.repository.js';

@Injectable()
export class KyselyOidcTransactionsRepository
  implements OidcTransactionsRepository
{
  constructor(private readonly database: DatabaseService) {}

  // Guarda una nueva transacción antes de redirigir al usuario a Google.
  async create(transaction: CreateOidcTransaction): Promise<void> {
    await sql`
      INSERT INTO public.oidc_transactions (
        state_hash,
        nonce,
        code_verifier,
        browser_binding_hash,
        expires_at
      )
      VALUES (
        ${transaction.stateHash},
        ${transaction.nonce},
        ${transaction.codeVerifier},
        ${transaction.browserBindingHash},
        ${transaction.expiresAt}
      )
    `.execute(this.database.db);
  }

  // Consume la transacción de forma atómica:
  // solo puede utilizarse una vez y debe estar vigente.
  async consume(
    stateHash: string,
    browserBindingHash: string,
  ): Promise<ConsumedOidcTransaction | null> {
    const result = await sql<ConsumedOidcTransaction>`
      UPDATE public.oidc_transactions
      SET consumed_at = now()
      WHERE state_hash = ${stateHash}
        AND browser_binding_hash = ${browserBindingHash}
        AND consumed_at IS NULL
        AND expires_at > now()
      RETURNING nonce, code_verifier
    `.execute(this.database.db);

    // Si no se actualizó ninguna fila, la transacción no es válida.
    return result.rows[0] ?? null;
  }
}
