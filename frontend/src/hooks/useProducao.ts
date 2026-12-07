import { useQuery } from "@tanstack/react-query";
import { fetchProducao } from "@/services/monitoramento-producao";

/** Produção real por CNES; cache longo porque a fonte só muda a cada release. */
export function useProducao() {
  return useQuery({
    queryKey: ["monitoramento", "producao"],
    queryFn: fetchProducao,
    staleTime: 30 * 60 * 1000,
    retry: false,
    // A primeira carga roda no servidor em segundo plano: consulta de novo até ficar pronta.
    refetchInterval: (q) => (q.state.data?.carregando ? 5000 : false),
  });
}
