import { nomePrioritarioCanonico } from "@/lib/equipamento-catalogo";
import { chaveEquipamentoFiltro } from "@/lib/monitoramento-filtro-equipamentos";

/** Rótulo que o resumo dá aos itens controlados por valor, fora das famílias prioritárias. */
export const ROTULO_OUTROS_EQUIPAMENTOS =
  "Outros equipamentos (Não prioritários)";

export interface FiltrosDeFamilia {
  /** Chave canônica do filtro de equipamento do painel. */
  equipamento: string | null;
  /** Classe do filtro de equipamento: prioritários, outros ou todos. */
  classe: "todos" | "prioritario" | "outro";
  /** Família escolhida num gráfico do painel. */
  familiaLocal: string | null;
}

/**
 * Decide se uma família de equipamento passa nos filtros do painel que são por equipamento
 * (equipamento, classe e família do gráfico). O filtro por instrumento sozinho deixaria passar
 * os outros itens do mesmo instrumento. Devolve `null` quando nenhum desses filtros está ativo.
 */
export function filtroDeFamilia(
  f: FiltrosDeFamilia,
): ((familia: string) => boolean) | null {
  if (!f.equipamento && f.classe === "todos" && !f.familiaLocal) return null;
  return (familia) => {
    const prioritaria =
      familia !== ROTULO_OUTROS_EQUIPAMENTOS &&
      nomePrioritarioCanonico(familia) !== null;
    if (f.classe === "prioritario" && !prioritaria) return false;
    if (f.classe === "outro" && prioritaria) return false;
    if (f.equipamento && chaveEquipamentoFiltro(familia) !== f.equipamento)
      return false;
    if (f.familiaLocal && familia !== f.familiaLocal) return false;
    return true;
  };
}
