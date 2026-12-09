/** A busca do topo vale como CNES quando só tem os 7 dígitos do número; nome ou outro texto não abre o mapa. */
export function cnesDaBusca(busca: string): string | null {
  const texto = busca.trim();
  return /^\d{7}$/.test(texto) ? texto : null;
}
