/**
 * Confere se o banco de dados está acessível.
 * Classe abstrata para servir de token de injeção sem acoplar o controlador ao Prisma.
 */
export abstract class VerificadorBancoDados {
  abstract verificarConexao(): Promise<void>;
}
