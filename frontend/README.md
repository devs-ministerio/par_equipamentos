# Frontend do SISGEO

Aplicação React do SISGEO. Fala só com a API do backend (`/api` em produção, via rewrite do Vercel; `VITE_API_BASE_URL` em desenvolvimento). Visão geral do produto e das rotas no [README da raiz](../README.md).

## Stack

React 19, TypeScript, Vite, Tailwind CSS v4 (CSS-first, sem `tailwind.config.js`) e shadcn/ui. Dados assíncronos com TanStack Query, contratos HTTP validados com Zod, formulários com React Hook Form, rotas com `react-router-dom`, mapas com Leaflet e D3. Versões exatas em `package.json`.

## Rodando

```bash
npm install
cp .env.example .env   # VITE_API_BASE_URL=http://localhost:8000
npm run dev
```

Sobe em `http://localhost:5173`. Para entrar é preciso um usuário do backend local (ver o README da raiz).

## Comandos

```bash
npm run dev            # servidor de desenvolvimento
npm run build          # tsc -b e vite build
npm run typecheck      # tsc -b
npm run lint           # oxlint
npm run format:check   # prettier (npm run format grava)
npm run test           # vitest (jsdom)
npm run test:coverage  # vitest com a trava de cobertura
npm run test:e2e       # Playwright (E2E_EMAIL e E2E_SENHA)
```

O rate limit de login do backend pode atrapalhar execuções seguidas do E2E.

## Estrutura de `src/`

```
pages/                 # só compõem a rota
components/features/   # componentes de domínio (flat, kebab-case, sem barrel)
components/{ui,layout,common}/   # shadcn, layout e primitivas compartilhadas
hooks/                 # TanStack Query por domínio
services/              # clientes HTTP por domínio, com schema Zod
lib/                   # http-client, csrf, layout, validações, derivações
types/  utils/  data/  styles/
```

Toda chamada passa por `lib/http-client.ts` (cookies, CSRF, mutex de refresh, uma repetição, `ApiError`). Resposta validada com Zod antes de virar tipo de domínio. Mostrar `mensagemSeguraDoErro()`, nunca `error.message`. A paleta vive em `src/index.css`. Convenções completas de nomes e componentes no [`CLAUDE.md`](../CLAUDE.md).

## Deploy

Vercel publica sozinho a cada merge na `master` (`vercel.json`: rewrite de SPA e de `/api` para o backend).
