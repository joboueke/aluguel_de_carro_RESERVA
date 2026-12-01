import { IsInt, IsNumber, IsPositive } from 'class-validator';

export class PagamentoConfirmadoDto {
  @IsInt()
  @IsPositive()
  cobranca_id!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  valor_pago!: number;
}
