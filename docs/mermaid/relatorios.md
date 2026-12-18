# Mapa dos relatórios do monitoramento (revisão 2, de 18/12/2026)

## Objetivo e escopo

Página `/monitoramento-equipamentos/relatorios`: carteira filtrada, prévia e download de quatro tipos (Equipamentos, Instrumentos, Propostas e Produção). Equipamentos, Instrumentos e Propostas saem em Excel ou Word. Produção sai só em Excel. Lido de `routers/relatorios.py`, `services/relatorios*.py`, `relatorio-carteira.tsx`, `relatorio-exportacao-carteira.tsx` e `relatorio-previa-exportacao.tsx`, na `master` em 18/12/2026. O relatório de mérito está em [analise-de-merito.md](analise-de-merito.md).

Mudanças da revisão 2: tipo Produção, referência do período (início de operação e inauguração prevista), prévia com 8 linhas por página e só as colunas-chave, nome do arquivo com os filtros usados, ficha do Word sem cabeçalho "Campo/Informação" e limites de leitura.

## 1. Da tela ao arquivo

```mermaid
flowchart TD
  P["/monitoramento-equipamentos/relatorios"]:::tela --> F["Filtros da carteira<br/>escopo, etapa, situação, programa, equipamento, período"]
  F --> TP["Tipo de relatório<br/>Propostas, Instrumentos, Equipamentos, Produção"]:::tela
  TP --> CMP{"compativel(tipo, filtro)?"}
  CMP -- não --> DES["Opção desabilitada"]
  CMP -- sim --> CFG["Configurar: janela com prévia"]:::tela
  CFG --> PRE["GET /relatorios/previa<br/>8 linhas por página, colunas-chave"]
  PRE --> POP["Nível e formato"]:::tela
  POP --> DL["GET /relatorios?formato=xlsx ou docx<br/>10 por minuto por sessão"]
  DL --> MON["montar_relatorio_monitorado"]
  MON --> ARQ["Arquivo com tipo, filtros usados,<br/>recorte e nível no nome"]
  classDef tela fill:#2A4D9B,color:#fff,stroke:#2A4D9B
```

A prévia confere o recorte e mostra só as colunas-chave de cada tipo (por exemplo, Instrumento, Estabelecimento de Saúde, Município, UF e Situação). O arquivo gerado traz todas as colunas. Em Equipamentos com período por início de operação, a prévia já avisa que só entram equipamentos em operação.

## 2. Regra de compatibilidade tipo × etapa

```mermaid
flowchart LR
  E{"Etapa do filtro"} -- "propostas" --> PR["Só Propostas"]
  E -- "monitorado" --> MO["Instrumentos, Equipamentos e Produção"]
  E -- "vazia" --> TD["Os quatro"]
  S{"situacao_origem"} -- "instrumento" --> NN["Nenhum tipo"]
  S -- "monitoramento" --> MO
  S -- "proposta" --> PR
```

Produção conta como etapa `monitorado`, igual a Equipamentos e Instrumentos. A função `compativel` é do frontend (`relatorio-exportacao-carteira.tsx`).

## 3. O que cada tipo traz

```mermaid
flowchart TD
  EQ["Equipamentos"] --> N1["Simplificado ou Completo<br/>Excel ou Word"]
  IN["Instrumentos"] --> N2["Só Completo<br/>Excel ou Word"]
  PP["Propostas"] --> N3["Só Completo<br/>Excel ou Word"]
  PD["Produção"] --> N4["Só Completo<br/>Só Excel"]
  PP --> D["Tudo sem parceria formalizada;<br/>com parceria vira instrumento FAF"]
  N1 --> LIMPA["descartar_colunas_vazias<br/>coluna sem dado some"]
  N2 --> LIMPA
  N3 --> LIMPA
  N1 --> FICHA["Word: ficha por registro,<br/>sem cabeçalho Campo e Informação"]
  N2 --> FICHA
  N3 --> FICHA
  N4 --> RJ["Word pedido: erro<br/>O relatório de Produção só existe em Excel"]:::risco
  classDef risco fill:#fff3cd,stroke:#a16207,color:#422006
```

No frontend, Instrumentos, Propostas e Produção desabilitam o nível Simplificado, e Produção oculta o botão Word. O backend também recusa Word para Produção. Equipamento usa o nome canônico do catálogo (ex.: "Mamógrafo"). Instrumento é exibido por `exibir_instrumento`, processo por `formatar_processo`, CNPJ por `formatar_cnpj`.

## 4. Período e referência

```mermaid
flowchart TD
  R{"Referência do período"} --> A["Ano do instrumento<br/>padrão"]
  R --> I["Início de operação"]
  R --> V["Inauguração prevista"]
  R --> DT["Data do evento<br/>só Concluídos e Entregues"]:::risco
  I --> T1["Vale em Equipamentos,<br/>Instrumentos e Produção"]
  V --> T2["Vale em Equipamentos e Instrumentos<br/>Produção recusa"]
  T1 --> SO["Em Equipamentos, com ano informado:<br/>só equipamento em operação"]
  T1 --> PR["Em Produção: o período recorta os instrumentos<br/>sem ele, vale a data de entrega"]
  classDef risco fill:#fff3cd,stroke:#a16207,color:#422006
```

As opções da tela são as três primeiras (as mesmas do Painel de gestão). Os anos vêm de `anos_da_referencia` e `no_periodo` (`relatorios_periodo_etapa.py`). Em início de operação, equipamento planejado de instrumento já entregue fica fora do recorte (`situacoes_do_recorte`). Com a referência de início de operação ou inauguração prevista, só Equipamentos, Instrumentos e Produção aceitam; nos demais o backend devolve erro de validação e pede o ano do instrumento. A data do evento exige uma extração por evento (Concluídos ou Entregues) e é recusada nos demais tipos.

## 5. Relatório de Produção

```mermaid
flowchart TD
  REC["Recorte de instrumentos<br/>filtros e referência"] --> ETA["carregar_etapas<br/>só modo_operacao preenchido"]
  ETA --> NUM["Números de instrumento em operação"]
  SER["producao_serie<br/>release vigente"] --> MP["montar_producao"]
  NUM --> FIL["Filtra séries por instrumento,<br/>família e data de entrega"]
  MP --> FIL
  FIL --> VAR["Variação bruta:<br/>média depois ÷ média antes − 1"]
  FIL --> SS["Aba Sem produção:<br/>entrega sem série no CNES"]
  VAR --> XL["Excel: Produção, Por equipamento,<br/>Série mensal, Sem produção"]
  SS --> XL
  MP -- "sem release vigente" --> AV["Aviso: produção ainda<br/>não carregada"]:::risco
  classDef risco fill:#fff3cd,stroke:#a16207,color:#422006
```

A variação usa a média dos meses antes da entrega e dos meses seguintes, sem contar o mês da entrega, e descarta o último mês carregado, que ainda decai (como no Painel). A coluna "Produção 2026" soma todos os meses carregados do ano. Não compara com estabelecimentos semelhantes. Produtividade de Acelerador Linear, Ultrassom e Mamógrafo segue como placeholder, sem valor normativo. As séries vêm de `producao_serie` (ver [banco-de-dados.md](banco-de-dados.md#7-produção-e-habilitações)).

## 6. Limites e nome do arquivo

| Item | Regra | Fonte |
| --- | --- | --- |
| Download | 10 por minuto por sessão | `routers/relatorios.py` |
| Word simultâneo | Uma geração por vez; outra recebe "ocupado" | `relatorios_admissao.py` |
| Instrumentos no monitoramento | Teto de 2.000 instrumentos lidos | `LIMITE_MONITORAMENTO_RELATORIO` |
| Convênios e propostas | Teto de 5.000 registros | `LIMITE_RELATORIO` |
| Excesso | Erro "O recorte excede o limite seguro", nunca lista parcial | `listar_sem_truncar` |
| Nome do arquivo | tipo, equipamento, contratação, anos, recorte e nível, ex.: `equipamentos_acelerador-linear_2023_2026_brasil_completo.xlsx` | `nome_arquivo` |

## 7. Rotas antigas

```mermaid
flowchart LR
  A["GET /relatorios/encerrados"]:::off
  B["GET /relatorios/entregues"]:::off
  classDef off fill:#eee,stroke:#888,stroke-dasharray:4 3,color:#555
```

## Registro de funcionalidades

| Funcionalidade | Onde | Estado |
| --- | --- | --- |
| Prévia | `/relatorios/previa` | ativo |
| Download xlsx/docx | `/relatorios` | ativo, 10 por minuto por sessão |
| Equipamentos, Instrumentos, Propostas | `TipoRelatorio` | ativo |
| Produção (só Excel) | `producao_equipamentos` | ativo |
| Referência início de operação e inauguração prevista | `periodo_por` | ativo |
| `instrumentos_repasse`, `analise_merito` | `TipoRelatorio` | ativo no backend; mérito tem tela própria |

## Código sem uso

> [!warning] A confirmar
> `/relatorios/encerrados` e `/relatorios/entregues` (com `relatorios_encerrados.py` e `relatorios_entregues.py`) não têm chamada no frontend da `master` em 18/12/2026, mas o parâmetro `encerramento` ainda é usado na geração de arquivo de Concluídos e Entregues. Confirmar antes de remover.

## Limites desta análise

> [!warning] A confirmar
> Conteúdo de cada coluna e aba dos arquivos não foi mapeado; o diagrama mostra só o fluxo e as regras de escolha. As abas de Produção foram lidas de `relatorios_producao_modelo.py`; a ordem final das abas no Excel depende do `xlsx_builder` e não foi conferida abrindo um arquivo gerado. `situacao_origem=instrumento` desabilitar todos os tipos foi lido na função `compativel` do frontend.
