import { EmptyState } from "@/components/common/empty-state";
import { ErrorAlert } from "@/components/common/error-alert";
import { PainelCartao } from "@/components/features/painel-gestao-cartao";
import { RankingBarras } from "@/components/features/painel-gestao-ranking";
import { PainelProducaoControles } from "@/components/features/painel-producao-controles";
import { PainelProducaoMetricas } from "@/components/features/painel-producao-metricas";
import { PainelProducaoTabela } from "@/components/features/painel-producao-tabela";
import { PainelProducaoVisoes } from "@/components/features/painel-producao-visoes";
import { PainelBloco } from "@/components/features/painel-tecnico-estrutura";
import { Skeleton } from "@/components/ui/skeleton";
import { useProducaoPainel } from "@/hooks/useProducaoPainel";
import type { Etapas } from "@/lib/painel-gestao-andamento";
import { mensagemSeguraDoErro } from "@/lib/api-error";
import { rotuloEstabelecimento } from "@/lib/producao-painel";

export function PainelSecaoProducao({
  habilitacao,
  filtroFamilia,
  instrumentos,
  etapas,
  cnesFiltrado,
  onFiltrarCnes,
}: {
  habilitacao: string | null;
  /** Filtros por equipamento do painel (equipamento, classe e família do gráfico); `null` quando nenhum está ativo. */
  filtroFamilia: ((familia: string) => boolean) | null;
  /** Números dos instrumentos que passam nos filtros do painel. */
  instrumentos: ReadonlySet<string>;
  /** Etapas por instrumento: só entra equipamento em operação. */
  etapas: Etapas[];
  cnesFiltrado: string | null;
  onFiltrarCnes: (cnes: string | null) => void;
}) {
  const p = useProducaoPainel({
    habilitacao,
    filtroFamilia,
    instrumentos,
    etapas,
    cnesFiltrado,
  });
  const { real, recorte } = p;
  if (real.isLoading)
    return (
      <PainelBloco id="producao" titulo="Produção">
        <div role="status" aria-label="Carregando produção">
          <Skeleton className="h-64 w-full" />
        </div>
      </PainelBloco>
    );
  if (real.isError)
    return (
      <PainelBloco id="producao" titulo="Produção">
        <ErrorAlert
          mensagem={mensagemSeguraDoErro(real.error)}
          onRetry={() => void real.refetch()}
        />
      </PainelBloco>
    );
  if (p.aguardandoCarga)
    return (
      <PainelBloco id="producao" titulo="Produção">
        <EmptyState
          titulo="Produção ainda não carregada"
          descricao="Os dados de produção por estabelecimento serão exibidos aqui depois da primeira carga."
        />
      </PainelBloco>
    );
  return (
    <PainelBloco id="producao" titulo="Produção">
      {p.ficticio && (
        <p
          role="note"
          className="m-0 inline-block rounded-md border border-warning/40 bg-warning/10 px-3 py-1 text-sm font-medium"
        >
          Dados fictícios
        </p>
      )}
      <PainelProducaoControles
        criterio={p.criterio}
        onCriterio={p.setCriterio}
        horizonte={p.horizonte}
        onHorizonte={p.setHorizonte}
      />
      <PainelProducaoMetricas
        recorte={recorte}
        resumo={p.resumo}
        horizonte={p.horizonte}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <PainelProducaoVisoes
          itens={recorte.itens}
          especiais={recorte.especiais}
          semProducao={recorte.semProducao}
          abas={p.abas}
          atual={p.atual}
          onEscolherVisao={p.setVisao}
          horizonte={p.horizonte}
          rotuloEquipamento={rotuloEstabelecimento(recorte.itens)}
          cnesFiltrado={cnesFiltrado}
          onFiltrarCnes={onFiltrarCnes}
        />
        <PainelCartao
          titulo={
            p.efeitoNaAba ? "Efeito líquido por equipamento" : "Equipamentos"
          }
        >
          <RankingBarras
            itens={p.ranking}
            selecionado={p.familia}
            onSelecionar={(f) => p.setFamilia(p.familia === f ? null : f)}
          />
        </PainelCartao>
      </div>
      <PainelProducaoTabela
        itens={p.porEquipamento.itens}
        especiais={p.porEquipamento.especiais}
        semProducao={p.porEquipamento.semProducao}
        aguardando={p.porEquipamento.aguardando}
      />
    </PainelBloco>
  );
}
