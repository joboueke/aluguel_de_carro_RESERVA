import { ConflictException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ReservasService } from './reservas.service.js';
import { PAPEL } from '../auth/papeis.js';

function montar(usuarioLocal: object | null = null) {
  const tx = {
    usuario: {
      findUnique: vi.fn().mockResolvedValue(usuarioLocal),
      create: vi.fn().mockResolvedValue({
        usuario_id: 4n,
      }),
    },
    reserva: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({
        reserva_id: 10n,
        usuario_id: 4n,
      }),
    },
  };

  const prisma = {
    $transaction: vi.fn(
      async (callback) => callback(tx),
    ),
  };

  const frota = {
    veiculoAtivo: vi.fn().mockResolvedValue(true),
    listarBloqueios: vi.fn().mockResolvedValue([]),
    buscarDiaria: vi.fn().mockResolvedValue(150),
  };

  const cobranca = {
    criarCobranca: vi.fn().mockResolvedValue(undefined),
  };

  const service = new ReservasService(
    prisma as never,
    frota as never,
    cobranca as never,
  );

  return { service, tx, cobranca };
}

const dto = {
  veiculoId: 5,
  retiradaPrevista: '2026-12-08T10:00:00.000Z',
  devolucaoPrevista: '2026-12-10T10:00:00.000Z',
};

const usuario = {
  sub: '4',
  papel: PAPEL.CLIENTE,
};

describe('ReservasService: sincronização de usuários', () => {
  it('cadastra automaticamente um usuário inexistente', async () => {
    const { service, tx, cobranca } = montar();

    await service.create(dto, usuario);

    expect(tx.usuario.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        usuario_id: 4n,
        usuario_nome: 'FROTA:4',
      }),
    });

    expect(tx.reserva.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        usuario_id: 4n,
      }),
    });

    expect(cobranca.criarCobranca)
      .toHaveBeenCalledWith(10, 300);
  });

  it('reutiliza um usuário já sincronizado', async () => {
    const { service, tx, cobranca } = montar({
      usuario_id: 4n,
      usuario_nome: 'FROTA:4',
    });

    await service.create(dto, usuario);

    expect(tx.usuario.create).not.toHaveBeenCalled();
    expect(tx.reserva.create).toHaveBeenCalled();
    expect(cobranca.criarCobranca).toHaveBeenCalled();
  });

  it('bloqueia conflitos de identidade', async () => {
    const { service, tx, cobranca } = montar({
      usuario_id: 4n,
      usuario_nome: 'Outro usuário',
    });

    await expect(
      service.create(dto, usuario),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(tx.usuario.create).not.toHaveBeenCalled();
    expect(tx.reserva.create).not.toHaveBeenCalled();
    expect(cobranca.criarCobranca).not.toHaveBeenCalled();
  });
});