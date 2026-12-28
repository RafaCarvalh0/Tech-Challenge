import { Cliente } from '../dominio/cliente';

export interface SaidaCliente {
  identificador: string;
  nome: string;
  cpfCnpj: string;
  email: string | null;
  criadoEm: Date;
}

export function paraSaidaCliente(cliente: Cliente): SaidaCliente {
  return {
    identificador: cliente.identificador,
    nome: cliente.nome,
    cpfCnpj: cliente.cpfCnpj.valor,
    email: cliente.email?.valor ?? null,
    criadoEm: cliente.criadoEm,
  };
}
