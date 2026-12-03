import { Test, TestingModule } from '@nestjs/testing';
import { ReservasService } from './reservas.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  FrotaClient,
  CobrancaClient,
} from '../integracao/servicos-externos.js';

describe('ReservasService', () => {
  let service: ReservasService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReservasService,
        {
          provide: PrismaService,
          useValue: {},
        },
        {
          provide: FrotaClient,
          useValue: {},
        },
        {
          provide: CobrancaClient,
          useValue: {},
        },
      ],
    }).compile();

    service = module.get<ReservasService>(ReservasService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});