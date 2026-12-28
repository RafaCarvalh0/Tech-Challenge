import { ErroValidacao } from '../../../compartilhado/dominio/erros';

// Maior endereço aceito pelo SMTP (RFC 5321).
const TAMANHO_MAXIMO = 254;
const FORMATO_EMAIL =
  /^[\w!#$%&'*+/=?^`{|}~-]+(\.[\w!#$%&'*+/=?^`{|}~-]+)*@([a-z\d]([a-z\d-]*[a-z\d])?\.)+[a-z][a-z\d-]*[a-z\d]$/;

export class Email {
  private constructor(readonly valor: string) {}

  static criar(entrada: string): Email {
    const valor = entrada.trim().toLowerCase();

    if (valor.length > TAMANHO_MAXIMO || !FORMATO_EMAIL.test(valor)) {
      throw new ErroValidacao('E-mail inválido');
    }

    return new Email(valor);
  }
}
