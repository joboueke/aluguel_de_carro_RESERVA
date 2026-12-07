import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { CreateReservaDto } from './dto/create-reserva.dto.js';
import { UpdateReservaDto } from './dto/update-reserva.dto.js';
import { StatusReserva } from './enums/status-reserva.enum.js';
import { CobrancaClient, FrotaClient } from '../integracao/servicos-externos.js';
import { PayloadToken, ehStaff } from '../auth/papeis.js';

// Reservas nestes status ocupam o veículo no período.
const STATUS_OCUPADOS = [
  StatusReserva.PENDENTE,
  StatusReserva.CONFIRMADA,
  StatusReserva.EM_ANDAMENTO,
];

const MS_POR_DIA = 86_400_000;

@Injectable()
export class ReservasService {
  private readonly logger = new Logger(ReservasService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly frota: FrotaClient,
    private readonly cobranca: CobrancaClient,
  ) {}

  async create(createReservaDto: CreateReservaDto, usuario: PayloadToken) {
    const retirada = new Date(createReservaDto.retiradaPrevista);
    const devolucao = new Date(createReservaDto.devolucaoPrevista);
    this.validarPeriodo(retirada, devolucao);

    // 1. Frota: o veículo existe, há bloqueios de manutenção e qual a diária.
    // O valor enviado pelo cliente (valorEstimado) é ignorado: o valor é calculado aqui.
    const ativo = await this.frota.veiculoAtivo(createReservaDto.veiculoId);

if (!ativo) {
  throw new BadRequestException('Veículo inexistente ou inativo.');
}

    const bloqueios = await this.frota.listarBloqueios(
      createReservaDto.veiculoId,
      retirada,
      devolucao,
    );
    if (bloqueios.length > 0) {
      throw new ConflictException('O veículo está bloqueado no período solicitado.');
    }

    const diaria = new Prisma.Decimal(
      await this.frota.buscarDiaria(createReservaDto.veiculoId),
    );
    const dias = Math.max(1, Math.ceil((devolucao.getTime() - retirada.getTime()) / MS_POR_DIA));
    const valor = diaria.mul(dias);

    // 2. Reserva: confere sobreposição e grava numa transação isolada.
    const reserva = await this.prisma.$transaction(
      async (tx) => {
        const conflito = await tx.reserva.findFirst({
          where: {
            reserva_veiculo_id: BigInt(createReservaDto.veiculoId),
            reserva_status: { in: STATUS_OCUPADOS },
            reserva_retirada_prevista: { lt: devolucao },
            reserva_devolucao_prevista: { gt: retirada },
          },
          select: { reserva_id: true },
        });

        if (conflito) {
          throw new ConflictException('O veículo já está reservado no período solicitado.');
        }

        const agora = new Date();
const usuarioId = BigInt(usuario.sub);

const usuarioLocal = await tx.usuario.findUnique({
  where: {
    usuario_id: usuarioId,
  },
});

const identificador = `FROTA:${usuarioId.toString()}`;

if (!usuarioLocal) {
  await tx.usuario.create({
    data: {
      usuario_id: usuarioId,
      usuario_nome: identificador,
      usuario_data_nascimento: null,
      usuario_validade_cnh: null,
      usuario_criado_em: agora,
      usuario_atualizado_em: agora,
    },
  });
} else if (usuarioLocal.usuario_nome !== identificador) {
  throw new ConflictException(
    'Conflito de identidade entre Frota e Reserva.',
  );
}

return tx.reserva.create({
          data: {
            // Dono da reserva é o usuário autenticado.
            usuario_id: BigInt(usuario.sub),
            reserva_veiculo_id: BigInt(createReservaDto.veiculoId),
            reserva_retirada_prevista: retirada,
            reserva_devolucao_prevista: devolucao,
            reserva_valor_estimado: valor,

            reserva_retirada_real: null,
            reserva_devolucao_real: null,
            reserva_cancelada: null,

            reserva_status: StatusReserva.PENDENTE,
            reserva_criada: agora,
            reserva_atualizada: agora,
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    // 3. Cobrança. Se falhar, a reserva é desfeita (compensação).
    try {
      await this.cobranca.criarCobranca(
        Number(reserva.reserva_id),
        Number(valor.toFixed(2)),
      );
    } catch (erro) {
      await this.prisma.reserva.update({
        where: { reserva_id: reserva.reserva_id },
        data: {
          reserva_status: StatusReserva.CANCELADA,
          reserva_cancelada: new Date(),
          reserva_atualizada: new Date(),
        },
      });
      throw erro;
    }

    return reserva;
  }

  // Cliente vê só as próprias reservas. Admin e funcionário veem todas.
  async findAll(usuario: PayloadToken) {
  if (ehStaff(usuario.papel)) {
    return this.prisma.reserva.findMany({
      where: undefined,
    });
  }

  const usuarioId = BigInt(usuario.sub);

  const usuarioLocal = await this.prisma.usuario.findUnique({
    where: { usuario_id: usuarioId },
  });

  if (
    !usuarioLocal ||
    usuarioLocal.usuario_nome !== `FROTA:${usuarioId}`
  ) {
    return [];
  }

  return this.prisma.reserva.findMany({
    where: { usuario_id: usuarioId },
  });
}

  // Cliente que não é dono recebe 404, para não revelar que a reserva existe.
  async findOne(id: number, usuario: PayloadToken) {
  const reserva = await this.buscarOuFalhar(id);

  if (!ehStaff(usuario.papel)) {
    const usuarioId = BigInt(usuario.sub);

    if (reserva.usuario_id !== usuarioId) {
      throw new NotFoundException(
        `Reserva com ID ${id} não encontrada`,
      );
    }

    const usuarioLocal = await this.prisma.usuario.findUnique({
      where: { usuario_id: usuarioId },
    });

    if (
      !usuarioLocal ||
      usuarioLocal.usuario_nome !== `FROTA:${usuarioId}`
    ) {
      throw new NotFoundException(
        `Reserva com ID ${id} não encontrada`,
      );
    }
  }

  return reserva;
}

  async update(id: number, updateReservaDto: UpdateReservaDto) {
    // Lança 404 se a reserva não existir.
    const existente = await this.buscarOuFalhar(id);

    const retirada = updateReservaDto.retiradaPrevista
      ? new Date(updateReservaDto.retiradaPrevista)
      : existente.reserva_retirada_prevista;

    const devolucao = updateReservaDto.devolucaoPrevista
      ? new Date(updateReservaDto.devolucaoPrevista)
      : existente.reserva_devolucao_prevista;

    this.validarPeriodo(retirada, devolucao);
    if (
  updateReservaDto.veiculoId !== undefined &&
  BigInt(updateReservaDto.veiculoId) !== existente.reserva_veiculo_id
) {
  const ativo = await this.frota.veiculoAtivo(
    updateReservaDto.veiculoId,
  );

  if (!ativo) {
    throw new BadRequestException('Veículo inexistente ou inativo.');
  }
}

    return this.prisma.reserva.update({
      where: { reserva_id: BigInt(id) },
      data: {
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

  async remove(id: number, usuario: PayloadToken) {
    const reserva = await this.findOne(id, usuario);

    if (reserva.reserva_status === StatusReserva.CANCELADA) {
      throw new BadRequestException('Esta reserva já está cancelada');
    }

    if (reserva.reserva_status === StatusReserva.CONCLUIDA) {
      throw new BadRequestException(
        'Não é possível cancelar uma reserva concluída',
      );
    }

    // Cancela as cobranças antes da reserva. Se falhar, a reserva continua ativa
    // e a operação pode ser repetida, porque o cancelamento de cobrança é idempotente.
    const cobrancas = await this.cobranca.listarPorReserva(id);
    for (const item of cobrancas.filter((c) => c.cobranca_status !== 2)) {
      await this.cobranca.cancelarCobranca(item.cobranca_id);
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

  /** Chamado pela Cobrança quando o pagamento da reserva é confirmado. */
  async confirmarPagamento(id: number, cobrancaId: number, valorPago: number) {
    const reserva = await this.buscarOuFalhar(id);

    // Idempotente: uma segunda notificação não altera nada.
    if (reserva.reserva_status === StatusReserva.CONFIRMADA) {
      return reserva;
    }

    if (reserva.reserva_status !== StatusReserva.PENDENTE) {
      throw new ConflictException('Só é possível confirmar reservas pendentes.');
    }

    this.logger.log(
      `Reserva ${id} confirmada pela cobrança ${cobrancaId} (valor pago: ${valorPago}).`,
    );

    return this.prisma.reserva.update({
      where: { reserva_id: BigInt(id) },
      data: {
        reserva_status: StatusReserva.CONFIRMADA,
        reserva_atualizada: new Date(),
      },
    });
  }

  // Busca sem checar dono. Só para uso interno do serviço.
  private async buscarOuFalhar(id: number) {
    const reserva = await this.prisma.reserva.findUnique({
      where: { reserva_id: BigInt(id) },
    });

    if (!reserva) {
      throw new NotFoundException(`Reserva com ID ${id} não encontrada`);
    }

    return reserva;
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
