# Dicionário de dados: Produção e habilitações

Produção assistencial por CNES (séries mensais por release) e habilitações em oncologia (rede CACON/UNACON). Escrito a partir dos modelos em `backend/app/db/models.py` e das migrations `f2a3b4c5d6e7` e `c8c85bc01f6f`, conferido em 18/12/2026. Legenda e convenções em [README](README.md).

## `habilitacao_onco`

Habilitações em oncologia (rede CACON/UNACON) por estabelecimento e mês de referência.

Chave primária: `dt_referencia`, `cnes`. Colunas: 20. Uso: 388 linhas em produção (contagem exata de 18/12/2026).

Instantâneo mensal, lido de `REDE_ONCO (DADOS).xlsx` (equipe de dados) e carregado por `scripts/sincronizar_habilitacoes_onco.py --referencia AAAAMM`. A carga regrava só o mês pedido; os outros meses ficam como estão. Entram as habilitações `REDEONCO_01` a `13` e o ano (`14`); os aceleradores ficam de fora porque os equipamentos vêm do monitoramento. A habilitação exibida é a do último mês carregado, não a vigente na data da entrega. Sem chave estrangeira: o `cnes` liga ao CNES de outras tabelas só pelo valor.

Colunas:

| Coluna | Tipo | Nulo | Descrição | Regra |
| --- | --- | --- | --- | --- |
| `dt_referencia` | integer | não | Mês de referência do instantâneo, no formato AAAAMM. | PK |
| `cnes` | varchar(7) | não | CNES do estabelecimento, com zeros à esquerda. | PK, índice `ix_habilitacao_onco_cnes` |
| `estabelecimento` | varchar(255) | não | Nome do estabelecimento na fonte. |  |
| `cod_ibge` | integer | sim | Código IBGE do município. |  |
| `municipio` | varchar(120) | sim | Nome do município na fonte. |  |
| `uf` | varchar(2) | não | Sigla da UF. | índice `ix_habilitacao_onco_ref_uf` (`dt_referencia`, `uf`) |
| `alta_complexidade` | boolean | não | Habilitação de alta complexidade em oncologia (`REDEONCO_01`). | padrão `false` |
| `cacon` | boolean | não | Habilitado como CACON (`REDEONCO_02`). | padrão `false` |
| `unacon` | boolean | não | Habilitado como UNACON (`REDEONCO_03`). | padrão `false` |
| `serv_radio` | boolean | não | Serviço de radioterapia (`REDEONCO_04`). | padrão `false` |
| `cmp_hospitalar` | boolean | não | Complemento hospitalar (`REDEONCO_06`). | padrão `false` |
| `ser_hematologia` | boolean | não | Serviço de hematologia (`REDEONCO_07`). | padrão `false` |
| `ser_radioterapia` | boolean | não | Serviço de radioterapia (`REDEONCO_08`). | padrão `false` |
| `ser_oncoped` | boolean | não | Serviço de oncologia pediátrica (`REDEONCO_09`). | padrão `false` |
| `ser_exclusivo_hematologia` | boolean | não | Serviço exclusivo de hematologia (`REDEONCO_10`). | padrão `false` |
| `ser_exclusivo_oncoped` | boolean | não | Serviço exclusivo de oncologia pediátrica (`REDEONCO_11`). | padrão `false` |
| `sev_cacon_ped` | boolean | não | CACON com oncologia pediátrica (`REDEONCO_12`). | padrão `false` |
| `ser_hospgeralcironco` | boolean | não | Hospital geral com cirurgia oncológica (`REDEONCO_13`). | padrão `false` |
| `ano_habilitacao` | smallint | sim | Ano da habilitação (`REDEONCO_14`); a carga aceita de 1990 a 2100. |  |
| `carregado_em` | timestamptz | sim | Quando a linha foi carregada. | padrão `now()` |

> [!warning] A confirmar
> O significado de cada sigla `REDEONCO_*` segue o dicionário da planilha de origem, que não está no repositório. Os rótulos acima vêm dos nomes das colunas e de `app/pipeline/habilitacoes_onco.py`.

## `producao_release`

Release da API privada de produção mensal. Só uma fica vigente.

Chave primária: `versao`. Colunas: 3. Uso: 1 linha em produção (contagem exata de 18/12/2026).

Cada release é carregada por inteiro, na mesma transação, e só vira vigente depois de gravada. A anterior continua guardada. Carga por `scripts/sincronizar_producao.py`, chamada pelo workflow `producao_cnes.yml` (cron diário às 11:00 UTC, ligado por `ATUALIZACOES_PRODUCAO_CNES_ATIVAS`), que sonda a versão da API a cada rodada.

Restrições:

- Único `uq_producao_release_vigente`: (vigente) WHERE (vigente), garante no máximo uma release vigente

Colunas:

| Coluna | Tipo | Nulo | Descrição | Regra |
| --- | --- | --- | --- | --- |
| `versao` | texto | não | Identificador da release na API (`ReleaseId`). | PK |
| `vigente` | boolean | não | Release em uso pelo app. | padrão `false` |
| `carregado_em` | timestamptz | não | Quando a release foi gravada. | padrão `now()` |

## `producao_serie`

Série mensal de procedimentos por release, família de equipamento e CNES.

Chave primária: `versao`, `familia`, `cnes`. Colunas: 6. Uso: 473 linhas em produção (contagem exata de 18/12/2026).

Cobre os instrumentos entregues e os CNES de comparação. Qualquer consulta que falhe aborta a carga sem gravar release parcial. `mensal` soma procedimentos e fontes por competência, de `cobertura_inicio` a `cobertura_fim`, com zero nos meses sem registro. Sem chave estrangeira para `cnes_estabelecimento`: o `cnes` liga só pelo valor.

Chaves estrangeiras:

| Coluna | Destino | Ao excluir |
| --- | --- | --- |
| `versao` | [`producao_release`](producao-habilitacoes.md#producao_release).`versao` | CASCADE |

Colunas:

| Coluna | Tipo | Nulo | Descrição | Regra |
| --- | --- | --- | --- | --- |
| `versao` | texto | não | Release a que a série pertence. | PK, FK `producao_release.versao` (CASCADE) |
| `familia` | texto | não | Família de equipamento da série. | PK, índice `ix_producao_serie_familia_cnes` (`familia`, `cnes`) |
| `cnes` | varchar(7) | não | CNES do estabelecimento. | PK |
| `cobertura_inicio` | varchar(6) | não | Primeira competência coberta, AAAAMM. |  |
| `cobertura_fim` | varchar(6) | não | Última competência coberta, AAAAMM. |  |
| `mensal` | integer[] | não | Total mensal de procedimentos, um valor por competência de `cobertura_inicio` a `cobertura_fim`. |  |
