import { ErroValidacao } from '../../../compartilhado/dominio/erros';
import { Email } from './email';

describe('Email', () => {
  it('remove espaços das pontas e converte para minúsculas', () => {
    expect(Email.criar('  Ana.Souza@Example.COM ').valor).toBe(
      'ana.souza@example.com',
    );
  });

  it.each([
    ['sem arroba', 'ana.example.com'],
    ['com domínio incompleto', 'ana@example'],
    ['com mais de um destinatário', 'ana@example.com,maria@example.com'],
    ['com quebra de linha', 'ana@example.com\nbcc:maria@example.com'],
    ['com pontos seguidos', 'ana..souza@example.com'],
    ['longo demais', `${'a'.repeat(250)}@example.com`],
  ])('rejeita e-mail %s', (_descricao, entrada) => {
    expect(() => Email.criar(entrada)).toThrow(ErroValidacao);
  });
});
