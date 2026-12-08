# Checklist de subida: seção Produção do Painel de gestão (08/12/2026)

Branch `feat/painel-producao`: 87 commits à frente da `master`, 0 atrás. Nada foi enviado ao remoto. Cada passo que grava em produção ou fora do worktree precisa de autorização explícita ("pode gravar", "pode subir").

## O que sobe

- **Backend:** `GET /monitoramento/producao` (novo, só aditivo), tabelas `producao_release`, `producao_serie` e `habilitacao_onco` (migrations `f2a3b4c5d6e7` e `c8c85bc01f6f`, head único), carga `scripts.sincronizar_producao`, executor `producao` em `atualizar_dados_producao.py`, workflow `producao_cnes.yml` (agendamento desligado), captura `producao_cnes`.
- **Frontend:** seção Produção e filtro de habilitação no Painel de gestão; divisão em hooks e componentes menores; testes.
- **Sem mudança** em `package.json`, `uv.lock`, `pyproject.toml`, `vercel.json` ou `render.yaml`. Nenhuma variável nova no Render (a carga roda no GitHub Actions).
- **Scripts de dado** (não rodam sozinhos): `dispensar_inauguracao_mamografos_concluidos.py` e `sincronizar_habilitacoes_onco.py`.

## Antes de mesclar

- [ ] Decidir o que a seção mostra em produção enquanto não há release carregada. Hoje cai em "Dados fictícios" (útil em desenvolvimento). **Recomendação:** em produção mostrar estado vazio ("Produção ainda não carregada") e deixar os dados de exemplo só em desenvolvimento.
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

7. [ ] **Habilitações em oncologia**, antes da produção (são elas que definem os estabelecimentos de comparação): `python -m scripts.sincronizar_habilitacoes_onco --referencia AAAAMM` sem `--aplicar` (simulação), depois com `--aplicar --confirmo-host HOST`. Exige o parquet de apoio (`gerar_apoio_habilitacoes_onco.py`).
8. [ ] **Inauguração dispensada dos mamógrafos concluídos:** `python -m scripts.dispensar_inauguracao_mamografos_concluidos` (simulação) e só então `--aplicar --confirmo-host HOST`. Sem isso, o número de equipamentos em operação fica abaixo do esperado (no clone de homologação a diferença foi de 89 para 114).
9. [ ] **Secrets no environment Production** do GitHub (são seus): `SISGEO_DADOS_API_BASE_URL`, `AWS_DEFAULT_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`.
10. [ ] **Primeira carga de produção, manual e supervisionada:** workflow `producao_cnes.yml` por `workflow_dispatch` (~4 min, 4 consultas em paralelo). Conferir a captura `producao_cnes` com status `ok`, a versão da release e `select count(*) from producao_serie`.
11. [ ] Só depois, se desejado, criar a variável `ATUALIZACOES_PRODUCAO_CNES_ATIVAS=true` (liga o cron das 08:00 de Brasília).

## Conferência final (olhando a tela)

- [ ] Seção Produção sem o aviso "Dados fictícios", com abas Regular, Retomada, Serviço novo e Sem produção.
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
