import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ReservasService } from './reservas.service.js';
import { PAPEL } from '../auth/papeis.js';

// Reserva de outro cliente (usuário 99), usada para testar o isolamento.
const reservaDeOutro = {
  reserva_id: 1n,
  usuario_id: 99n,
  reserva_status: 1,
};

function montar() {
  const prisma = {
  usuario: {
    findUnique: vi.fn().mockResolvedValue({
      usuario_id: 5n,
      usuario_nome: 'FROTA:5',
    }),
  },
  reserva: {
      findUnique: vi.fn().mockResolvedValue(reservaDeOutro),
      findMany: vi.fn().mockResolvedValue([]),
    },
  };
  const service = new ReservasService(prisma as never, {} as never, {} as never);
  return { service, prisma };
}

describe('ReservasService: isolamento por usuário', () => {
  it('cliente não consegue ver reserva de outro usuário (404)', async () => {
    const { service } = montar();
    await expect(
      service.findOne(1, { sub: '5', papel: PAPEL.CLIENTE }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('funcionário vê reserva de qualquer cliente', async () => {
    const { service } = montar();
    await expect(
      service.findOne(1, { sub: '2', papel: PAPEL.FUNCIONARIO }),
    ).resolves.toEqual(reservaDeOutro);
  });

  it('cliente lista só as próprias reservas', async () => {
    const { service, prisma } = montar();
    await service.findAll({ sub: '5', papel: PAPEL.CLIENTE });
    expect(prisma.reserva.findMany).toHaveBeenCalledWith({
      where: { usuario_id: 5n },
    });
  });

  it('funcionário lista todas as reservas', async () => {
    const { service, prisma } = montar();
    await service.findAll({ sub: '2', papel: PAPEL.FUNCIONARIO });
    expect(prisma.reserva.findMany).toHaveBeenCalledWith({ where: undefined });
  });
  it('cliente com conflito de identidade não lista reservas', async () => {
  const { service, prisma } = montar();

  prisma.usuario.findUnique.mockResolvedValue({
    usuario_id: 5n,
    usuario_nome: 'Usuario antigo',
  });

  await expect(
    service.findAll({ sub: '5', papel: PAPEL.CLIENTE }),
  ).resolves.toEqual([]);

  expect(prisma.reserva.findMany).not.toHaveBeenCalled();
});

it('cliente com conflito de identidade não acessa reserva', async () => {
  const { service, prisma } = montar();

  prisma.reserva.findUnique.mockResolvedValue({
    reserva_id: 1n,
    usuario_id: 5n,
    reserva_status: 1,
  });

  prisma.usuario.findUnique.mockResolvedValue({
    usuario_id: 5n,
    usuario_nome: 'Usuario antigo',
  });

  await expect(
    service.findOne(1, { sub: '5', papel: PAPEL.CLIENTE }),
  ).rejects.toBeInstanceOf(NotFoundException);
});
});
