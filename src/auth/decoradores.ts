import { SetMetadata } from '@nestjs/common';
import { PapelCodigo } from './papeis.js';

export const CHAVE_PUBLICO = 'rota_publica';
export const CHAVE_SERVICO = 'rota_servico';
export const CHAVE_PAPEIS = 'papeis_permitidos';

// Rota sem login.
export const Publico = () => SetMetadata(CHAVE_PUBLICO, true);

// Rota só para chamadas entre serviços (X-Service-Token). Token de usuário não serve.
export const Servico = () => SetMetadata(CHAVE_SERVICO, true);

// Restringe a rota aos papéis informados.
export const Papeis = (...papeis: PapelCodigo[]) =>
  SetMetadata(CHAVE_PAPEIS, papeis);
