import { Module } from '@nestjs/common';
import { ReservasService } from './reservas.service.js';
import { ReservasController } from './reservas.controller.js';
import { CobrancaClient, FrotaClient } from '../integracao/servicos-externos.js';

@Module({
  controllers: [ReservasController],
  providers: [ReservasService, FrotaClient, CobrancaClient],
})
export class ReservasModule {}
