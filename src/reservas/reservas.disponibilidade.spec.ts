import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ReservasService } from './reservas.service.js';
import { PAPEL } from '../auth/papeis.js';
import { CreateReservaDto } from './dto/create-reserva.dto.js';

describe('ReservasService: disponibilidade do veículo', () => {
  it('impede a criação de reserva para veículo inativo', async () => {
    const prisma = {
      $transaction: vi.fn(),
    };

    const frota = {
      veiculoAtivo: vi.fn().mockResolvedValue(false),
      listarBloqueios: vi.fn(),
      buscarDiaria: vi.fn(),
    };

    const cobranca = {
      criarCobranca: vi.fn(),
    };

    const service = new ReservasService(
      prisma as never,
      frota as never,
      cobranca as never,
    );

    const dto = {
      veiculoId: 1,
      retiradaPrevista: '2026-12-08T10:00:00.000Z',
      devolucaoPrevista: '2026-12-10T10:00:00.000Z',
    } as CreateReservaDto;

    await expect(
      service.create(dto, {
        sub: '1',
        papel: PAPEL.CLIENTE,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(frota.veiculoAtivo).toHaveBeenCalledWith(1);
    expect(frota.listarBloqueios).not.toHaveBeenCalled();
    expect(frota.buscarDiaria).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(cobranca.criarCobranca).not.toHaveBeenCalled();
  });

  it('impede a troca da reserva para um veículo inativo', async () => {
    const prisma = {
      reserva: {
        findUnique: vi.fn().mockResolvedValue({
          reserva_id: 1n,
          reserva_veiculo_id: 1n,
          reserva_retirada_prevista: new Date('2026-12-08T10:00:00Z'),
          reserva_devolucao_prevista: new Date('2026-12-10T10:00:00Z'),
        }),
        update: vi.fn(),
      },
    };

    const frota = {
      veiculoAtivo: vi.fn().mockResolvedValue(false),
    };

    const service = new ReservasService(
      prisma as never,
      frota as never,
      {} as never,
    );

    await expect(
      service.update(1, { veiculoId: 2 }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(frota.veiculoAtivo).toHaveBeenCalledWith(2);
    expect(prisma.reserva.update).not.toHaveBeenCalled();
  });
});