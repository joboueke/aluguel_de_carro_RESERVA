// Códigos gravados em usuario.usuario_papel no serviço de Frota.
export const PAPEL = {
  ADMIN: 1,
  FUNCIONARIO: 2,
  CLIENTE: 3,
} as const;

export type PapelCodigo = (typeof PAPEL)[keyof typeof PAPEL];

// Dados que o token JWT carrega.
export interface PayloadToken {
  sub: string;
  papel: PapelCodigo;
}

// Admin e funcionário enxergam e alteram reservas de qualquer cliente.
export function ehStaff(papel: PapelCodigo): boolean {
  return papel === PAPEL.ADMIN || papel === PAPEL.FUNCIONARIO;
}
