import {
  BadGatewayException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { FrotaClient } from './servicos-externos.js';

describe('FrotaClient: validação de veículo ativo', () => {
  const frota = new FrotaClient();

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('retorna true quando o veículo está ativo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ veiculo_status: 1 }),
          { status: 200 },
        ),
      ),
    );

    await expect(frota.veiculoAtivo(1)).resolves.toBe(true);
  });

  it('retorna false quando o veículo está inativo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ veiculo_status: 0 }),
          { status: 200 },
        ),
      ),
    );

    await expect(frota.veiculoAtivo(1)).resolves.toBe(false);
  });

  it('retorna false quando o veículo não existe', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(null, { status: 404 }),
      ),
    );

    await expect(frota.veiculoAtivo(999)).resolves.toBe(false);
  });

  it('retorna erro 503 quando a Frota está indisponível', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('Falha de conexão')),
    );

    await expect(frota.veiculoAtivo(1))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('retorna erro 502 quando a resposta não contém o status', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({}),
          { status: 200 },
        ),
      ),
    );

    await expect(frota.veiculoAtivo(1))
      .rejects.toBeInstanceOf(BadGatewayException);
  });
});