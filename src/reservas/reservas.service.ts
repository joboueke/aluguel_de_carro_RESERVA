import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateReservaDto } from './dto/create-reserva.dto.js';
import { UpdateReservaDto } from './dto/update-reserva.dto.js';
import { StatusReserva } from './enums/status-reserva.enum.js';

@Injectable()
export class ReservasService {
  constructor(private readonly prisma: PrismaService) {}

  create(createReservaDto: CreateReservaDto) {
    const retirada = new Date(createReservaDto.retiradaPrevista);
    const devolucao = new Date(createReservaDto.devolucaoPrevista);
    this.validarPeriodo(retirada, devolucao);

    const agora = new Date();

    return this.prisma.reserva.create({
      data: {
        usuario_id: BigInt(createReservaDto.usuarioId),
        reserva_veiculo_id: BigInt(createReservaDto.veiculoId),
        reserva_retirada_prevista: retirada,
        reserva_devolucao_prevista: devolucao,
        reserva_valor_estimado: createReservaDto.valorEstimado,

        reserva_retirada_real: null,
        reserva_devolucao_real: null,
        reserva_cancelada: null,

        reserva_status: StatusReserva.PENDENTE,
        reserva_criada: agora,
        reserva_atualizada: agora,
      },
    });
  }

  findAll() {
    return this.prisma.reserva.findMany();
  }

  async findOne(id: number) {
    const reserva = await this.prisma.reserva.findUnique({
      where: { reserva_id: BigInt(id) },
    });

    if (!reserva) {
      throw new NotFoundException(`Reserva com ID ${id} não encontrada`);
    }

    return reserva;
  }

  async update(id: number, updateReservaDto: UpdateReservaDto) {
    // Lança 404 se a reserva não existir.
    const existente = await this.findOne(id);

    const retirada = updateReservaDto.retiradaPrevista
      ? new Date(updateReservaDto.retiradaPrevista)
      : existente.reserva_retirada_prevista;

    const devolucao = updateReservaDto.devolucaoPrevista
      ? new Date(updateReservaDto.devolucaoPrevista)
      : existente.reserva_devolucao_prevista;

    this.validarPeriodo(retirada, devolucao);

    return this.prisma.reserva.update({
      where: { reserva_id: BigInt(id) },
      data: {
        usuario_id:
          updateReservaDto.usuarioId !== undefined
            ? BigInt(updateReservaDto.usuarioId)
            : undefined,

        reserva_veiculo_id:
          updateReservaDto.veiculoId !== undefined
            ? BigInt(updateReservaDto.veiculoId)
            : undefined,

        reserva_retirada_prevista: updateReservaDto.retiradaPrevista
          ? retirada
          : undefined,

        reserva_devolucao_prevista: updateReservaDto.devolucaoPrevista
          ? devolucao
          : undefined,

        reserva_valor_estimado: updateReservaDto.valorEstimado,
        reserva_atualizada: new Date(),
      },
    });
  }

  async remove(id: number) {
    const reserva = await this.findOne(id);

    if (reserva.reserva_status === StatusReserva.CANCELADA) {
      throw new BadRequestException('Esta reserva já está cancelada');
    }

    if (reserva.reserva_status === StatusReserva.CONCLUIDA) {
      throw new BadRequestException(
        'Não é possível cancelar uma reserva concluída',
      );
    }

    return this.prisma.reserva.update({
      where: { reserva_id: BigInt(id) },
      data: {
        reserva_status: StatusReserva.CANCELADA,
        reserva_cancelada: new Date(),
        reserva_atualizada: new Date(),
      },
    });
  }

  private validarPeriodo(retirada: Date, devolucao: Date) {
    if (isNaN(retirada.getTime()) || isNaN(devolucao.getTime())) {
      throw new BadRequestException('Datas inválidas.');
    }

    if (devolucao <= retirada) {
      throw new BadRequestException(
        'A data de devolução deve ser posterior à data de retirada.',
      );
    }
  }
}
