import { PageHeader } from "@/components/common/page-header";
import { CardColaborador } from "@/components/features/card-colaborador";
import { ErrorAlert } from "@/components/common/error-alert";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthSession } from "@/hooks/useAuthSession";
import { usePainelGestao } from "@/hooks/usePainelGestao";
import { cnesDaBusca } from "@/lib/painel-gestao-busca";
import { PainelGestaoFiltros } from "@/components/features/painel-gestao-filtros";
import { PainelGestaoRecortes } from "@/components/features/painel-gestao-recortes";
import { MonitoramentoPainelGeografia } from "@/components/features/monitoramento-painel-geografia";
import {
  PainelBloco,
  PainelNavegacao,
} from "@/components/features/painel-tecnico-estrutura";
import {
  PainelSecaoEvolucao,
  PainelSecaoVisaoGeral,
} from "@/components/features/painel-gestao-secao-geral";
import { PainelSecaoAndamento } from "@/components/features/painel-gestao-secao-andamento";
import { PainelSecaoComposicao } from "@/components/features/painel-gestao-secao-composicao";
import { PainelSecaoProducao } from "@/components/features/painel-gestao-secao-producao";
import {
  ROTULO_FILTRO_LOCAL,
  type FiltroLocal,
} from "@/lib/painel-gestao-derivados";

const SECOES = [
  { id: "visao-geral", rotulo: "Visão geral" },
  { id: "evolucao", rotulo: "Evolução" },
  { id: "andamento", rotulo: "Andamento" },
  { id: "composicao", rotulo: "Composição" },
  { id: "producao", rotulo: "Produção" },
  { id: "territorio", rotulo: "Território" },
];

const header = (
  <PageHeader
    eyebrow="Monitoramento interno"
    title="Painel de gestão"
    description="Visão consolidada dos instrumentos monitorados: andamento, composição e território."
    actions={<CardColaborador />}
  />
);

export function MonitoramentoPainelPage() {
  const p = usePainelGestao();
  const sessao = useAuthSession();
  const { resumoQuery, instrumentosQuery, conveniosQuery } = p;
  const { resumo, d, filtros, locais, alternarLocal } = p;
  if (
    resumoQuery.isError ||
    instrumentosQuery.isError ||
    conveniosQuery.isError
  ) {
    return (
      <div>
        {header}
        <ErrorAlert
          mensagem="Não foi possível carregar o painel de gestão."
          onRetry={() => {
            resumoQuery.refetch();
            instrumentosQuery.refetch();
            conveniosQuery.refetch();
          }}
        />
      </div>
    );
  }
  if (!resumo || !d || !p.instrumentos || !p.convenios) {
    return (
      <div>
        {header}
        <div className="grid gap-3" role="status" aria-label="Carregando">
          <Skeleton className="h-24" />
          <Skeleton className="h-72" />
        </div>
      </div>
    );
  }
  const comum = { d, filtros, locais, alternarLocal };
  return (
    <div className="space-y-6 pb-8">
      {header}
      <PainelNavegacao
        itens={SECOES}
        filtros={<PainelGestaoFiltros filtros={filtros} />}
      />
      <PainelGestaoRecortes
        filtros={filtros}
        recortesGraficos={(
          Object.entries(locais) as [FiltroLocal, string][]
        ).map(([campo, valor]) => ({
          rotulo: ROTULO_FILTRO_LOCAL[campo],
          valor,
          remover: () => alternarLocal(campo, valor),
        }))}
        limpar={() => {
          filtros.limparFiltros();
          p.setLocais({});
        }}
      />
      <div className="-mt-3 space-y-12">
        <PainelSecaoVisaoGeral {...comum} />
        <PainelSecaoEvolucao
          {...comum}
          anoSelecionado={p.anoSelecionado}
          alternarAno={p.alternarAno}
        />
        <PainelSecaoAndamento {...comum} />
        <PainelSecaoComposicao
          d={d}
          filtros={filtros}
          mostrarCompletude={sessao.usuarioAtual?.role === "admin"}
        />
        <PainelSecaoProducao
          habilitacao={filtros.habilitacao}
          filtroFamilia={p.filtroFamilia}
          cnesFiltrado={filtros.cnes}
          onFiltrarCnes={filtros.setCnes}
          etapas={resumo.etapas_por_instrumento}
          instrumentos={p.numerosFiltrados}
          anoInicio={filtros.anoInicio}
          anoFim={filtros.anoFim}
        />
        <PainelBloco id="territorio" titulo="Território">
          <MonitoramentoPainelGeografia
            instrumentos={p.instrumentosFiltrados}
            equipamentosPorNumero={p.equipamentosPorNumero}
            cnesFiltrado={filtros.cnes ?? cnesDaBusca(filtros.busca)}
          />
        </PainelBloco>
      </div>
    </div>
  );
}
