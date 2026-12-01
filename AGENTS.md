<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# SimplifyERP Frontend

Contexto rápido para qualquer agente (ou humano) que for mexer neste repositório. O bloco acima é gerado
automaticamente pelo `next dev` — não apague, ele volta sozinho.

## O que é o SimplifyERP

Sistema de gestão para pequenos negócios de qualquer segmento (mercados, lojas, restaurantes, cafés) que substitui caderno de estoque +
app de vendas + planilha financeira por um hub único, com módulos que ligam/desligam conforme o negócio
cresce. Este repo é o client Next.js — landing page de marketing + painel autenticado. Toda a documentação
de arquitetura/domínio vive no repo backend (`SimplifyERP-backend/docs/`), não aqui.

**Modelo de distribuição atual (importante):** por enquanto o app é entregue como uma consultoria — não
existe cadastro público. Só a equipe Simplify logada (`super_admin` ou `consultant`) cria um novo cliente, em
`/dashboard/tenants/novo`. Papéis e módulos em dois níveis (liberado pelo consultor × ligado pelo dono) estão
descritos no `AGENTS.md` do backend. Não existe mais `/signup` público; se você achar referências a "cadastro grátis"
em algum lugar do código de marketing, é resquício e deve ser tratado como bug, não como funcionalidade.

## Estrutura

- `src/app/page.tsx` — landing page de marketing, composta pelos componentes `src/components/modern-*.tsx`
  (`ModernHero`, `ModernCta`, etc.) + `three-canvas.tsx` (cena Three.js do hero, com parallax por scroll e
  mouse). Paleta: fundo `stone-950`, acentos `amber`/`emerald`, fonte de destaque `Fraunces` (display/itálico)
  + `Geist` (corpo), cor `paper` (creme) pra cards claros — ver `src/app/globals.css`.
- `src/app/login/page.tsx` — login.
- `src/app/dashboard/` — área autenticada. `layout.tsx` é Server Component: busca `GET /v1/auth/me` e
  `GET /v1/establishment/modules` (campo `accessible` = o que *esta conta* usa; operador só vê os módulos da
  estação dele) e monta a navegação por papel — **uma entrada por módulo**, nada de telas internas de um
  módulo no menu lateral.
  - `dashboard/page.tsx` — Visão geral: cards dos módulos ativos (cada um com um resumo curto) ou, para a
    equipe Simplify, atalhos de Clientes/Novo cliente/Consultores. Não é a tela de nenhum módulo específico.
  - **Cada módulo tem a sua área** em `dashboard/<modulo>/`, com `layout.tsx` próprio (cabeçalho + abas) e
    visão geral do módulo. Registre a rota em `MODULE_HOME` (`src/lib/modules.ts`) para o módulo aparecer no
    menu e no card da Visão geral; sem rota, ele aparece como "em breve".
  - `dashboard/cardapio-digital/` — módulo Cardápio Digital: visão geral do módulo (resumo + primeiros
    passos), `pedidos/` (kanban: Novos → Em preparo → Prontos, tempo real via SSE `/api/app/kitchen/stream` +
    polling de segurança, sons via Web Audio em `kitchen-sounds.ts`, alertas de atenção/atraso configuráveis
    pelo dono, mute por aparelho no `localStorage`), `cardapio/` e `mesas/` (QR Codes com a lib `qrcode`).
  - `dashboard/pdv/` — módulo PDV: Caixa (`pos-board.tsx`: vendas abertas, catálogo com busca/leitor de código
    de barras, desconto, pagamentos com troco, finalizar) e Faturamento (`faturamento/`: líquido, CMV, lucro,
    margem, quebras, caixas do dia e "Fechar o dia" com histórico; `resumo/` redireciona para lá).
    **Caixa (turno):** `cash-bar.tsx` no topo do PDV (painel e terminal) — abrir com fundo de troco, suprimento,
    sangria (PIN do admin fora do painel) e fechamento às cegas; sem caixa aberto não dá para receber. O catálogo vem dos módulos ativos
    (Estoque e/ou Cardápio Digital, ou só itens avulsos). Textos falam em "venda", nunca "comanda".
    Com vários terminais, cada um vê só as próprias vendas (e as compartilhadas, ex. da mesa); o painel vê todas
    com o nome do caixa (`showTerminal`). "Cancelar venda" pede o PIN do administrador fora do painel (`isAdmin`).
    **Layout adaptativo:** com até uma venda aberta o caixa funciona como supermercado (cupom grande, total em
    destaque, lançar o primeiro item já abre a venda, ao finalizar fica "Caixa livre"); com duas ou mais vendas
    abertas ao mesmo tempo (mesas/balcão) vira caixa de restaurante, com a lista de vendas. A troca é automática.
    Estorno de pagamento também pede o PIN do administrador fora do painel.
  - `dashboard/estoque/` — módulo Estoque: Produtos (custo médio, margem, marca, fornecedor, estoque ideal,
    entrada/acerto/perda/consumo), `compras/` (rascunho → lançar; `?sugestao=` abre a compra pela reposição),
    `fornecedores/`, `movimentacoes/` (kardex, filtros por GET), `inventario/` (contagem às cegas) e
    `relatorios/` (posição valorizada, ABC, sugestão de compra, parados). Campos com largura fixa usam
    `inputBaseClass` (o `inputClass` tem `w-full`).
  - Simplify: `dashboard/clientes/` (liberar módulos por cliente), `dashboard/tenants/novo/`,
    `dashboard/consultores/` (só `super_admin`).
  - Dono: `dashboard/estacoes/` (estações de trabalho: módulos, pareamento do computador e operadores com PIN),
    `dashboard/modulos/` (liga/desliga só os liberados; o resto aparece bloqueado). Todos: `dashboard/conta/`.
- `src/app/terminal/` — **modo terminal** (computador da estação, como um caixa de supermercado; modelo
  copiado de Square/Toast/Odoo POS). Três estados: não pareado → digita o código gerado no painel
  (`pair-screen`); pareado → tela de PIN do operador (`pin-screen`); operador identificado → tela cheia só com
  os módulos da estação + "Bloquear" (`terminal-shell`). Sem menu do painel e sem "Minha conta". Usa cookies
  próprios (`simplifyerp_device`, `simplifyerp_terminal_session/refresh`) e o proxy `/api/terminal/app/*`
  (allowlist só com o que as telas operacionais usam). As telas operacionais dos módulos são reaproveitadas
  (ex.: `KitchenBoard`, `PosBoard` e `ProductsManager` recebem `apiBase="/api/terminal/app"`).
- **O app é agnóstico de segmento**: o tipo de negócio é a combinação de módulos ativos. Não escreva textos que
  assumam restaurante ("restaurante", "comanda", "garçom") fora do módulo Cardápio Digital e da página da mesa.
- `src/app/m/[token]/` — página **pública** do cliente na mesa (sem login, mobile-first, tema claro). Chama a
  API direto do navegador (`publicFetch`) para o rate limit do backend ver o IP real de cada cliente.
- `src/app/api/app/[...path]/route.ts` — proxy autenticado genérico para o backend, com allowlist de
  recursos (`menu`, `tables`, `kitchen`, `establishment/*`, `admin`); repassa SSE sem bufferizar. Os demais
  Route Handlers em `src/app/api/**` seguem o padrão antigo (um por rota).
- Sessão: cookies httpOnly `simplifyerp_session` (access token, ~15 min) e `simplifyerp_refresh` (7 dias).
  `src/proxy.ts` renova o access token antes de expirar — telas como a cozinha ficam abertas o dia todo.
  O backend rotaciona o refresh token e trata reuso como roubo, então o proxy compartilha **uma** renovação
  por refresh token entre requests simultâneas (cache em memória de 60s, por instância do Next). Com várias
  instâncias, isso precisa virar um cache compartilhado (ex. Redis) ou um período de tolerância no backend.
  Os cookies só são setados no login/refresh — nunca em `/api/admin/tenants` (quem cria o tenant é o admin,
  a sessão dele não muda).
- `src/proxy.ts` — **não é `middleware.ts`**. A partir do Next.js 16 esse arquivo foi renomeado de
  `middleware` pra `proxy` (mesma função, nome novo). Protege `/dashboard/:path*` e renova a sessão; não
  valida o JWT (isso é trabalho do backend em cada request).
- `src/lib/api.ts` — wrapper de fetch fino usado tanto pelos Route Handlers quanto pelos Server Components.

## Como as sprints estão organizadas

O planejamento de execução (sprints e tarefas) vive no repo backend, em
[`../SimplifyERP-backend/sprints/`](../SimplifyERP-backend/sprints), mesmo cobrindo trabalho deste repositório
— cada tarefa entrega uma fatia ponta a ponta (backend + frontend juntos), então faz sentido ficar num lugar
só. Ver o `sprints/README.md` de lá pro template e status atualizado antes de assumir que uma tela não existe.

## Testes / verificação

Não há test runner instalado (só `pnpm lint` e `pnpm build`). Para validar fluxos de UI, suba `pnpm dev`
localmente com o backend rodando e `NEXT_PUBLIC_API_URL` apontando pra ele (`.env.local`), e teste via
navegador ou Playwright — não existe suíte automatizada de UI ainda.
