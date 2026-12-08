import { useMemo, useState } from "react";
import { useProducao } from "@/hooks/useProducao";
import type { Etapas } from "@/lib/painel-gestao-andamento";
import {
  gerarControlesFicticios,
  gerarProducaoFicticia,
} from "@/lib/producao-ficticia";
import type { CriterioPareamento } from "@/lib/producao-impacto";
import type { Horizonte } from "@/lib/producao-janelas";
import {
  type DadosProducao,
  instrumentosEmOperacao,
  montarAbas,
  montarRanking,
  recortarProducao,
} from "@/lib/producao-painel";
import { resumirImpacto } from "@/lib/producao-resumo";
import { visaoAtual, type Visao } from "@/lib/producao-visoes";

export interface FiltrosProducaoPainel {
  habilitacao: string | null;
  filtroFamilia: ((familia: string) => boolean) | null;
  instrumentos: ReadonlySet<string>;
  etapas: Etapas[];
  cnesFiltrado: string | null;
}

/** Estado e cálculos da seção Produção: parâmetros da comparação, recortes, abas e ranking. */
export function useProducaoPainel({
  habilitacao,
  filtroFamilia,
  instrumentos,
  etapas,
  cnesFiltrado,
}: FiltrosProducaoPainel) {
  const [familia, setFamilia] = useState<string | null>(null);
  const [criterio, setCriterio] = useState<CriterioPareamento>("producao");
  const [horizonte, setHorizonte] = useState<Horizonte>(6);
  const [visao, setVisao] = useState<Visao>("regular");
  const real = useProducao();
  // API respondeu sem release carregada (falha de rede é erro, nunca dado de exemplo).
  const semRelease = !real.isLoading && !real.isError && !real.data?.disponivel;
  // Dado de exemplo só existe em desenvolvimento; em produção a seção avisa que a produção ainda não foi carregada.
  const ficticio = semRelease && import.meta.env.DEV;
  const aguardandoCarga = semRelease && !import.meta.env.DEV;
  const dados = useMemo<DadosProducao>(() => {
    if (real.data?.disponivel)
      return {
        series: real.data.series,
        semSerie: real.data.semSerie,
        reserva: real.data.reserva,
      };
    return {
      series: gerarProducaoFicticia(),
      semSerie: [],
      reserva: gerarControlesFicticios(),
    };
  }, [real.data]);
  const emOperacao = useMemo(() => instrumentosEmOperacao(etapas), [etapas]);
  const base = useMemo(
    () => ({
      dados,
      criterio,
      horizonte,
      habilitacao,
      filtroFamilia,
      instrumentos,
      emOperacao,
      ficticio,
    }),
    [
      dados,
      criterio,
      horizonte,
      habilitacao,
      filtroFamilia,
      instrumentos,
      emOperacao,
      ficticio,
    ],
  );
  const geral = useMemo(
    () => recortarProducao({ ...base, nome: null, cnes: null }),
    [base],
  );
  const porEquipamento = useMemo(
    () =>
      familia
        ? recortarProducao({ ...base, nome: familia, cnes: null })
        : geral,
    [base, geral, familia],
  );
  const abas = montarAbas(geral, porEquipamento);
  const atual = visaoAtual(abas, visao) ?? "regular";
  // Aba de retomada ou serviço novo com um só estabelecimento: os cards seguem esse estabelecimento.
  const casosDaAba = porEquipamento.especiais.filter((c) => c.tipo === atual);
  const unico =
    !cnesFiltrado && casosDaAba.length === 1 ? casosDaAba[0].serie.cnes : null;
  const recorte = useMemo(
    () =>
      unico
        ? recortarProducao({ ...base, nome: familia, cnes: unico })
        : porEquipamento,
    [base, familia, unico, porEquipamento],
  );
  return {
    real,
    ficticio,
    aguardandoCarga,
    criterio,
    setCriterio,
    horizonte,
    setHorizonte,
    setVisao,
    familia,
    setFamilia,
    geral,
    porEquipamento,
    recorte,
    abas,
    atual,
    resumo: resumirImpacto(recorte.itens),
    efeitoNaAba: atual === "regular" || atual === "retomada",
    ranking: montarRanking(geral, atual),
  };
}
