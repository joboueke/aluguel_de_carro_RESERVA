import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Headers,
  ParseIntPipe,
  UnauthorizedException,
} from '@nestjs/common';
import { ReservasService } from './reservas.service.js';
import { CreateReservaDto } from './dto/create-reserva.dto.js';
import { UpdateReservaDto } from './dto/update-reserva.dto.js';
import { PagamentoConfirmadoDto } from './dto/pagamento-confirmado.dto.js';

@Controller('reservas')
export class ReservasController {
  constructor(private readonly reservasService: ReservasService) {}

  @Post()
  create(@Body() createReservaDto: CreateReservaDto) {
    return this.reservasService.create(createReservaDto);
  }

  @Get()
  findAll() {
    return this.reservasService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.reservasService.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateReservaDto: UpdateReservaDto,
  ) {
    return this.reservasService.update(id, updateReservaDto);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.reservasService.remove(id);
  }

  // Interno: chamado pela Cobrança quando o pagamento é confirmado.
  @Post(':id/pagamento-confirmado')
  pagamentoConfirmado(
    @Param('id', ParseIntPipe) id: number,
    @Headers('x-service-token') token: string,
    @Body() dto: PagamentoConfirmadoDto,
  ) {
    if (!this.tokenDeServicoValido(token)) {
      throw new UnauthorizedException('Token de serviço inválido.');
    }

    return this.reservasService.confirmarPagamento(
      id,
      dto.cobranca_id,
      dto.valor_pago,
    );
  }

  private tokenDeServicoValido(token: string | undefined): boolean {
    const esperado = process.env.SERVICE_TOKEN;
    return !!esperado && token === esperado;
  }
}
