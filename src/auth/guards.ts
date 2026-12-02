import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { CHAVE_PAPEIS, CHAVE_PUBLICO, CHAVE_SERVICO } from './decoradores.js';
import { PapelCodigo, PayloadToken } from './papeis.js';

export type RequisicaoAutenticada = Request & {
  usuario?: PayloadToken;
  servico?: boolean;
};

// Exige JWT válido, a menos que a rota seja pública ou de serviço.
@Injectable()
export class AutenticacaoGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const alvo = [context.getHandler(), context.getClass()];

    if (this.reflector.getAllAndOverride<boolean>(CHAVE_PUBLICO, alvo)) {
      return true;
    }

    const requisicao = context.switchToHttp().getRequest<RequisicaoAutenticada>();

    const tokenServico = requisicao.headers['x-service-token'];
    const esperado = process.env.SERVICE_TOKEN;
    if (esperado && tokenServico === esperado) {
      requisicao.servico = true;
      return true;
    }

    if (this.reflector.getAllAndOverride<boolean>(CHAVE_SERVICO, alvo)) {
      throw new UnauthorizedException('Token de serviço inválido.');
    }

    const [tipo, token] = requisicao.headers.authorization?.split(' ') ?? [];
    if (tipo !== 'Bearer' || !token) {
      throw new UnauthorizedException('Login necessário.');
    }

    try {
      requisicao.usuario = await this.jwt.verifyAsync<PayloadToken>(token);
    } catch {
      throw new UnauthorizedException('Sessão inválida ou expirada.');
    }
    return true;
  }
}

// Confere o papel do usuário nas rotas que declaram @Papeis.
@Injectable()
export class PapeisGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const permitidos = this.reflector.getAllAndOverride<PapelCodigo[]>(
      CHAVE_PAPEIS,
      [context.getHandler(), context.getClass()],
    );
    if (!permitidos?.length) return true;

    const requisicao = context.switchToHttp().getRequest<RequisicaoAutenticada>();
    const papel = requisicao.usuario?.papel;
    if (!papel || !permitidos.includes(papel)) {
      throw new ForbiddenException('Acesso negado para este usuário.');
    }
    return true;
  }
}
