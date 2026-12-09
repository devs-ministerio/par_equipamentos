# Checklist de subida: seção Produção do Painel de gestão (08/12/2026)

PR [#85](https://github.com/devs-ministerio/par_equipamentos/pull/85) (`feat/painel-producao`) aberto contra a `master`, sem conflito. Cada passo que grava em produção ou muda o remoto precisa de autorização explícita ("pode gravar", "pode subir"). Estado em 09/12/2026 no fim do documento.

## O que sobe

- **Backend:** `GET /monitoramento/producao` (novo, só aditivo), tabelas `producao_release`, `producao_serie` e `habilitacao_onco` (migrations `f2a3b4c5d6e7` e `c8c85bc01f6f`, head único), carga `scripts.sincronizar_producao`, executor `producao` em `atualizar_dados_producao.py`, workflow `producao_cnes.yml` (agendamento desligado), captura `producao_cnes`.
- **Frontend:** seção Produção e filtro de habilitação no Painel de gestão; divisão em hooks e componentes menores; testes.
- **Sem mudança** em `package.json`, `uv.lock`, `pyproject.toml`, `vercel.json` ou `render.yaml`. Nenhuma variável nova no Render (a carga roda no GitHub Actions).
- **Scripts de dado** (não rodam sozinhos): `dispensar_inauguracao_mamografos_concluidos.py` e `sincronizar_habilitacoes_onco.py`.

## Antes de mesclar

- [x] Sem release carregada, a seção mostra "Produção ainda não carregada". Os dados fictícios foram removidos do código (não existem mais em nenhum ambiente).
- [ ] `cd backend && uv run pytest` (com `TEST_DATABASE_URL` local, ver "Teste de banco novo" no `CLAUDE.md`), `uv run ruff check .` e `uv run mypy .`: achado fora da baseline é regressão.
- [ ] `cd frontend && npm run lint`, `npx tsc -b`, `npm run test`.
- [ ] Revisão do diff completo (86 arquivos) e escolha de quem abre o PR. **Autorização para push e PR.**

## Ordem de release (nunca inverter)

1. [ ] **Backup manual** (`backup_banco.yml`, workflow_dispatch). Confirmar objeto cifrado no R2 e a checagem de integridade.
2. [ ] **Pré-voo de posse** como `neondb_owner`: `backend/scripts/sql/normalizar_posse_aplicacao.sql` (banco `neondb`). Conferir `select current_database(), current_user` antes.
3. [ ] **Merge na `master`** (com autorização). O Vercel publica o frontend sozinho; o Render ainda roda a API antiga.
   - Janela até o deploy: a seção Produção mostra erro com "Tentar novamente" (rota nova ainda inexistente na API antiga). As outras seções não são afetadas.
4. [ ] **`migrar_banco.yml`** (faz checkout da `master`). Conferir o host ecoado pelo `alembic/env.py`. Depois: `SELECT version_num FROM alembic_version` = `c8c85bc01f6f` e `has_table_privilege('sigeo_runtime', 'producao_serie', 'DELETE')` verdadeiro para as três tabelas novas.
5. [ ] **Manual Deploy no Render** (o serviço não faz deploy automático). Aguardar ~2 min.
6. [ ] **Verificações:** `/health`, login, Painel de gestão carrega, `GET /monitoramento/producao` responde `disponivel=false`, relatório pequeno em DOCX e XLSX, notificações.

## Dados (cada gravação com "pode gravar", idealmente com backup recente)

7. [ ] **Habilitações em oncologia**, antes da produção (são elas que definem os estabelecimentos de comparação): `python -m scripts.sincronizar_habilitacoes_onco --referencia AAAAMM` sem `--aplicar` (simulação), depois com `--aplicar --confirmo-host HOST`. O arquivo de apoio já existe (`backend/data/apoio/habilitacoes_onco.parquet`, 388 estabelecimentos, fora do git); **falta definir o mês de referência**, que não vem no arquivo.
8. [x] ~~Inauguração dispensada dos mamógrafos concluídos~~ — obsoleto: conferido na produção em 09/12, há 0 instrumentos de mamógrafo concluídos sem resposta de inauguração (o ajuste já foi feito). O script `dispensar_inauguracao_mamografos_concluidos.py` não precisa rodar.
9. [ ] **Secrets no environment Production** do GitHub (são seus): `SISGEO_DADOS_API_BASE_URL`, `AWS_DEFAULT_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`.
10. [ ] **Primeira carga de produção, manual e supervisionada:** workflow `producao_cnes.yml` por `workflow_dispatch` (~4 min, 4 consultas em paralelo). **Antes**, igualar a última competência das quatro famílias na API (hoje o mamógrafo termina em 08/2026 e as demais em 09/2026). Conferir a captura `producao_cnes` com status `ok`, a versão da release e `select count(*) from producao_serie`.
11. [ ] Só depois, se desejado, criar a variável `ATUALIZACOES_PRODUCAO_CNES_ATIVAS=true` (liga o cron das 08:00 de Brasília).

## Conferência final (olhando a tela)

- [ ] Seção Produção sem o aviso "Produção ainda não carregada", com abas Regular, Retomada, Serviço novo e Sem produção.
- [ ] "Equipamentos entregues" bate com o número de equipamentos em operação do painel (na homologação, 113 na janela de 2022 a 2026).
- [ ] Tabela "Resultado por instrumento" com uma linha por data de entrega e todos os casos (inclusive "Aguardando").
- [ ] Filtros do painel (equipamento, classe, habilitação, CNES) chegam à seção Produção.
- [ ] 400px e 768px sem scroll horizontal na página.

## Reversão

- **Frontend:** voltar o deploy anterior no Vercel.
- **API:** voltar o deploy anterior no Render. As tabelas novas são aditivas e podem ficar.
- **Dados:** a carga mantém a release anterior se a nova falhar; restauração do banco inteiro só pelo `backend/scripts/restaurar_backup.sh` (RTO de 1 h não certificado).
- **Cron:** desligar com `ATUALIZACOES_PRODUCAO_CNES_ATIVAS=false`.

## Pendências conhecidas (não bloqueiam)

- Os gráficos de curva e calendário só mostram os valores mês a mês com o mouse; para teclado há apenas o resumo no `aria-label`.
- Testes de recaptura e Radar (`*_db`) falham com "Banco fora do escopo do clone protegido" no ambiente local; não têm relação com esta entrega.

## Estado em 09/12/2026

- **PR #85:** mesclável; o único check que falhava era formatação do backend (`ruff format`), corrigida e enviada (`afccf16`). Conferir o CI de novo antes do merge.
- **Banco de produção:** migration atual `e1f2a3b4c5d6`; as três tabelas novas (`habilitacao_onco`, `producao_release`, `producao_serie`) ainda não existem, como esperado. Último backup agendado com sucesso em 09/12 às 00:49 UTC; ainda assim, backup manual antes do release.
- **Ajustes de dados já feitos na produção (não fazem parte do PR):** inauguração dispensada em 14 aceleradores antigos (3 + 11) e previsões de 3 instrumentos reprogramadas, tudo com registro de auditoria. Aceleradores em operação: 134 (116 inaugurados e 18 dispensados). Diferenças esperadas contra a lista externa de 61: 954390 (entregue, inauguração ainda prevista) e 947527 (1 de 2 aceleradores entregue; a inauguração é por instrumento).
- **Segundo PR, independente (ainda local):** `fix/conclusao-exige-inauguracao`, sem migration. Com inauguração prevista, a data passa a ser obrigatória ao concluir o acompanhamento. Pode entrar no mesmo release (um só Manual Deploy no Render).
- **Pendências de decisão:** mês de referência das habilitações; competência final da API de produção; inauguração por unidade/entrega (947527) como plano à parte.
