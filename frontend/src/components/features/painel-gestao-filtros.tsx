import { Award } from "lucide-react";
import type { FiltrosMonitoramentoInterno } from "@/hooks/use-monitoramento-interno-filtros";
import { montarControlesFiltro } from "./painel-gestao-filtros-controles";
import { Opcoes } from "./painel-gestao-filtros-campos";
import { ApresentacaoFiltros } from "@/components/common/controles-filtro";

const HABILITACOES = [
  { value: "UNACON", label: "UNACON" },
  { value: "CACON", label: "CACON" },
  // Sem UNACON nem CACON, inclusive estabelecimentos sem nenhuma habilitação.
  { value: "OUTROS", label: "Outros" },
];

export function PainelGestaoFiltros({
  filtros,
}: {
  filtros: FiltrosMonitoramentoInterno;
}) {
  return (
    <ApresentacaoFiltros
      controles={[
        ...montarControlesFiltro(filtros),
        {
          rotulo: "Habilitação",
          icone: Award,
          ativo: !!filtros.habilitacao,
          conteudo: (fechar) => (
            <Opcoes
              rotulo="Habilitação"
              opcoes={HABILITACOES}
              valor={filtros.habilitacao}
              todos="Todas as habilitações"
              selecionar={(valor) => {
                filtros.setHabilitacao(valor);
                fechar();
              }}
            />
          ),
        },
      ]}
    />
  );
}
