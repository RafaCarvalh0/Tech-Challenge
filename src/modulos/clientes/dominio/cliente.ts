import { randomUUID } from 'node:crypto';

import { ErroValidacao } from '../../../compartilhado/dominio/erros';
import { CpfCnpj } from './cpf-cnpj';
import { Email } from './email';

interface EntradaCriarCliente {
  nome: string;
  cpfCnpj: string;
  email?: string | null;
}

interface EntradaRestaurarCliente extends EntradaCriarCliente {
  identificador: string;
  email: string | null;
  criadoEm: Date;
}

export class Cliente {
  private constructor(
    readonly identificador: string,
    readonly nome: string,
    readonly cpfCnpj: CpfCnpj,
    readonly email: Email | null,
    readonly criadoEm: Date,
  ) {}

  static criar(dadosEntrada: EntradaCriarCliente): Cliente {
    const nome = Cliente.normalizarNome(dadosEntrada.nome);
    return new Cliente(
      randomUUID(),
      nome,
      CpfCnpj.criar(dadosEntrada.cpfCnpj),
      Cliente.criarEmail(dadosEntrada.email),
      new Date(),
    );
  }

  static restaurar(dadosEntrada: EntradaRestaurarCliente): Cliente {
    return new Cliente(
      dadosEntrada.identificador,
      Cliente.normalizarNome(dadosEntrada.nome),
      CpfCnpj.criar(dadosEntrada.cpfCnpj),
      Cliente.criarEmail(dadosEntrada.email),
      dadosEntrada.criadoEm,
    );
  }

  atualizar(dadosEntrada: Partial<EntradaCriarCliente>): Cliente {
    return new Cliente(
      this.identificador,
      dadosEntrada.nome === undefined
        ? this.nome
        : Cliente.normalizarNome(dadosEntrada.nome),
      dadosEntrada.cpfCnpj === undefined
        ? this.cpfCnpj
        : CpfCnpj.criar(dadosEntrada.cpfCnpj),
      dadosEntrada.email === undefined
        ? this.email
        : Cliente.criarEmail(dadosEntrada.email),
      this.criadoEm,
    );
  }

  private static criarEmail(email?: string | null): Email | null {
    return email === undefined || email === null ? null : Email.criar(email);
  }

  private static normalizarNome(nome: string): string {
    const nomeNormalizado = nome.trim();
    if (!nomeNormalizado) {
      throw new ErroValidacao('Nome do cliente é obrigatório');
    }
    return nomeNormalizado;
  }
}
