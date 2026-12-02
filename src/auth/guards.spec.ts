import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AutenticacaoGuard, PapeisGuard } from './guards.js';
import { CHAVE_PAPEIS, CHAVE_PUBLICO, CHAVE_SERVICO } from './decoradores.js';
import { PAPEL } from './papeis.js';

const SEGREDO = 'segredo-de-teste';
const SERVICE_TOKEN = 'token-de-servico-teste';

function contexto(
  headers: Record<string, string>,
  metadados: Record<string, unknown> = {},
) {
  const requisicao: Record<string, unknown> = { headers };
  function handler() {}
  class Classe {}
  for (const [chave, valor] of Object.entries(metadados)) {
    Reflect.defineMetadata(chave, valor, handler);
  }
  const ctx = {
    switchToHttp: () => ({ getRequest: () => requisicao }),
    getHandler: () => handler,
    getClass: () => Classe,
  } as unknown as ExecutionContext;
  return { ctx, requisicao };
}

describe('AutenticacaoGuard', () => {
  beforeEach(() => {
    process.env.SERVICE_TOKEN = SERVICE_TOKEN;
  });
  afterEach(() => {
    delete process.env.SERVICE_TOKEN;
  });

  const guard = () =>
    new AutenticacaoGuard(new Reflector(), new JwtService({ secret: SEGREDO }));

  it('libera rota pública sem token', async () => {
    const { ctx } = contexto({}, { [CHAVE_PUBLICO]: true });
    await expect(guard().canActivate(ctx)).resolves.toBe(true);
  });

  it('recusa rota protegida sem token', async () => {
    const { ctx } = contexto({});
    await expect(guard().canActivate(ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('aceita JWT válido e grava o usuário na requisição', async () => {
    const jwt = new JwtService({ secret: SEGREDO });
    const token = await jwt.signAsync({ sub: '7', papel: PAPEL.CLIENTE });
    const { ctx, requisicao } = contexto({ authorization: `Bearer ${token}` });

    await expect(guard().canActivate(ctx)).resolves.toBe(true);
    expect(requisicao.usuario).toMatchObject({ sub: '7', papel: PAPEL.CLIENTE });
  });

  it('recusa JWT assinado com outro segredo', async () => {
    const outro = new JwtService({ secret: 'outro' });
    const token = await outro.signAsync({ sub: '7', papel: PAPEL.ADMIN });
    const { ctx } = contexto({ authorization: `Bearer ${token}` });
    await expect(guard().canActivate(ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rota de serviço aceita X-Service-Token', async () => {
    const { ctx, requisicao } = contexto(
      { 'x-service-token': SERVICE_TOKEN },
      { [CHAVE_SERVICO]: true },
    );
    await expect(guard().canActivate(ctx)).resolves.toBe(true);
    expect(requisicao.servico).toBe(true);
  });

  it('rota de serviço recusa JWT de usuário', async () => {
    const jwt = new JwtService({ secret: SEGREDO });
    const token = await jwt.signAsync({ sub: '1', papel: PAPEL.ADMIN });
    const { ctx } = contexto(
      { authorization: `Bearer ${token}` },
      { [CHAVE_SERVICO]: true },
    );
    await expect(guard().canActivate(ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

describe('PapeisGuard', () => {
  it('nega cliente em rota de funcionário', () => {
    const { ctx, requisicao } = contexto(
      {},
      { [CHAVE_PAPEIS]: [PAPEL.ADMIN, PAPEL.FUNCIONARIO] },
    );
    requisicao.usuario = { sub: '3', papel: PAPEL.CLIENTE };
    expect(() => new PapeisGuard(new Reflector()).canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('libera funcionário em rota de funcionário', () => {
    const { ctx, requisicao } = contexto(
      {},
      { [CHAVE_PAPEIS]: [PAPEL.ADMIN, PAPEL.FUNCIONARIO] },
    );
    requisicao.usuario = { sub: '2', papel: PAPEL.FUNCIONARIO };
    expect(new PapeisGuard(new Reflector()).canActivate(ctx)).toBe(true);
  });
});
