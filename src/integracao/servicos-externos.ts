import {
  BadGatewayException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';

const TIMEOUT_MS = 5000;
const MENSAGEM_INDISPONIVEL = 'Serviço externo indisponível no momento.';

function urlFrota(): string {
  return process.env.FROTA_URL ?? 'http://localhost:7542';
}

function urlCobranca(): string {
  return process.env.COBRANCA_URL ?? 'http://localhost:7544';
}

/**
 * Chamada HTTP a outro microserviço.
 * Falha de rede ou resposta 5xx vira 503 para o cliente da Reserva.
 */
async function chamar<T>(
  url: string,
  init: RequestInit = {},
): Promise<{ status: number; corpo: T | null }> {
  let resposta: Response;

  try {
    resposta = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        'X-Service-Token': process.env.SERVICE_TOKEN ?? '',
        ...(init.headers ?? {}),
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new ServiceUnavailableException(MENSAGEM_INDISPONIVEL);
  }

  if (resposta.status >= 500) {
    throw new ServiceUnavailableException(MENSAGEM_INDISPONIVEL);
  }

  const texto = await resposta.text();
  return {
    status: resposta.status,
    corpo: texto ? (JSON.parse(texto) as T) : null,
  };
}

@Injectable()
export class FrotaClient {
  /** Retorna true se o veículo existe, false se não existe (404). */
  async veiculoExiste(veiculoId: number): Promise<boolean> {
    const { status } = await chamar(`${urlFrota()}/veiculos/${veiculoId}`);

    if (status === 200) return true;
    if (status === 404) return false;
    throw new BadGatewayException('Resposta inesperada da frota.');
  }
  /** Verifica se o veículo existe e está ativo. */
async veiculoAtivo(veiculoId: number): Promise<boolean> {
  const { status, corpo } = await chamar<{
    veiculo_status: number;
  }>(`${urlFrota()}/veiculos/${veiculoId}`);

  if (status === 404) return false;

  if (
    status !== 200 ||
    !corpo ||
    typeof corpo.veiculo_status !== 'number'
  ) {
    throw new BadGatewayException('Resposta inesperada da frota.');
  }

  return corpo.veiculo_status === 1;
}

  /** Valor da diária da categoria do veículo, como texto decimal. */
  async buscarDiaria(veiculoId: number): Promise<string> {
    const { status, corpo } = await chamar<{ valor_diaria: string }>(
      `${urlFrota()}/veiculos/${veiculoId}/diaria`,
    );

    if (status !== 200 || !corpo) {
      throw new BadGatewayException('Não foi possível obter a diária do veículo.');
    }

    return corpo.valor_diaria;
  }

  /** Bloqueios ativos (ex.: manutenção) que se sobrepõem ao período. */
  async listarBloqueios(
    veiculoId: number,
    inicio: Date,
    fim: Date,
  ): Promise<unknown[]> {
    const query = new URLSearchParams({
      inicio: inicio.toISOString(),
      fim: fim.toISOString(),
    });

    const { status, corpo } = await chamar<unknown[]>(
      `${urlFrota()}/veiculos/${veiculoId}/bloqueios?${query.toString()}`,
    );

    if (status !== 200 || !corpo) {
      throw new BadGatewayException('Não foi possível consultar os bloqueios do veículo.');
    }

    return corpo;
  }
}

@Injectable()
export class CobrancaClient {
  async criarCobranca(reservaId: number, valorBase: number): Promise<void> {
    const { status } = await chamar(`${urlCobranca()}/charge`, {
      method: 'POST',
      body: JSON.stringify({
        reserva_id: reservaId,
        cobranca_valor_base: valorBase,
        cobranca_valor_adicional: 0,
        cobranca_valor_desconto: 0,
        cobranca_status: 0,
      }),
    });

    if (status < 200 || status > 299) {
      throw new ServiceUnavailableException('Não foi possível gerar a cobrança.');
    }
  }

  async listarPorReserva(
    reservaId: number,
  ): Promise<{ cobranca_id: string; cobranca_status: number }[]> {
    const { status, corpo } = await chamar<
      { cobranca_id: string; cobranca_status: number }[]
    >(`${urlCobranca()}/charge/reserva/${reservaId}`);

    // A cobrança responde 404 quando a reserva não tem cobranças.
    if (status === 404) return [];
    if (status < 200 || status > 299 || !corpo) {
      throw new ServiceUnavailableException('Não foi possível consultar as cobranças.');
    }

    return corpo;
  }

  async cancelarCobranca(cobrancaId: string): Promise<void> {
    const { status } = await chamar(`${urlCobranca()}/charge/${cobrancaId}`, {
      method: 'DELETE',
    });

    // 400 significa que a cobrança já estava excluída: tratamos como sucesso.
    if (status === 400) return;
    if (status < 200 || status > 299) {
      throw new ServiceUnavailableException('Não foi possível cancelar a cobrança.');
    }
  }
}
