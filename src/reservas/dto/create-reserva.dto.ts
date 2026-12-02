import {
  IsInt,
  IsOptional,
  IsNumber,
  IsDateString,
  IsPositive,
} from 'class-validator';


// O cliente é identificado pelo token, não pelo corpo da requisição.
export class CreateReservaDto {
  @IsInt()
  @IsPositive()
  veiculoId: number;

  @IsDateString()
  retiradaPrevista: string;

  @IsDateString()
  devolucaoPrevista: string;

  @IsOptional()
  @IsNumber()
  valorEstimado?: number;
}
