import { useQuery } from "@tanstack/react-query";
import { fetchProducao } from "@/services/monitoramento-producao";

/** Produção por CNES lida do banco; só muda a cada release, então o cache é longo. */
export function useProducao() {
  return useQuery({
    queryKey: ["monitoramento", "producao"],
    queryFn: fetchProducao,
    staleTime: 30 * 60 * 1000,
    retry: false,
  });
}
