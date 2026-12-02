/*Saves and consumes the dependencies.*/

// Datos necesarios para registrar un intento de inicio de sesión.
export interface CreateOidcTransaction {
  stateHash: string;
  nonce: string;
  codeVerifier: string;
  browserBindingHash: string;
  expiresAt: Date;
}

// Datos que necesitamos recuperar cuando Google devuelve al usuario.
export interface ConsumedOidcTransaction {
  nonce: string;
  code_verifier: string;
}

// Esta clase abstracta funciona como contrato y como token de inyección
// para que NestJS pueda utilizar cualquier implementación del repositorio.
export abstract class OidcTransactionsRepository {
  // función del create: Guardar una nueva transacción OIDC.
  abstract create(
    transaction: CreateOidcTransaction,
  ): Promise<void>;

  // Devuelve null si la transacción no existe, expiró,
  // ya fue utilizada o no corresponde al navegador.
  abstract consume(
    stateHash: string,
    browserBindingHash: string,
  ): Promise<ConsumedOidcTransaction | null>;
}
