import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  ParseIntPipe,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { ReservasService } from './reservas.service.js';
import { CreateReservaDto } from './dto/create-reserva.dto.js';
import { UpdateReservaDto } from './dto/update-reserva.dto.js';
import { PagamentoConfirmadoDto } from './dto/pagamento-confirmado.dto.js';
import { Papeis, Servico } from '../auth/decoradores.js';
import { PAPEL, PayloadToken } from '../auth/papeis.js';
import type { RequisicaoAutenticada } from '../auth/guards.js';

// Usuário do token. Rotas com login sempre têm esse dado.
function usuarioDaRequisicao(requisicao: RequisicaoAutenticada): PayloadToken {
  if (!requisicao.usuario) {
    throw new UnauthorizedException('Login necessário.');
  }
  return requisicao.usuario;
}

@Controller('reservas')
export class ReservasController {
  constructor(private readonly reservasService: ReservasService) {}

  @Post()
  create(
    @Body() createReservaDto: CreateReservaDto,
    @Req() requisicao: RequisicaoAutenticada,
  ) {
    return this.reservasService.create(
      createReservaDto,
      usuarioDaRequisicao(requisicao),
    );
  }

  @Get()
  findAll(@Req() requisicao: RequisicaoAutenticada) {
    return this.reservasService.findAll(usuarioDaRequisicao(requisicao));
  }

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Req() requisicao: RequisicaoAutenticada,
  ) {
    return this.reservasService.findOne(id, usuarioDaRequisicao(requisicao));
  }

  @Papeis(PAPEL.ADMIN, PAPEL.FUNCIONARIO)
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateReservaDto: UpdateReservaDto,
  ) {
    return this.reservasService.update(id, updateReservaDto);
  }

  @Delete(':id')
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Req() requisicao: RequisicaoAutenticada,
  ) {
    return this.reservasService.remove(id, usuarioDaRequisicao(requisicao));
  }

  // Interno: chamado pela Cobrança quando o pagamento é confirmado.
  @Servico()
  @Post(':id/pagamento-confirmado')
  pagamentoConfirmado(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PagamentoConfirmadoDto,
  ) {
    return this.reservasService.confirmarPagamento(
      id,
      dto.cobranca_id,
      dto.valor_pago,
    );
  }
}
