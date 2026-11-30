# The Burger House — baseline de maturidade de engenharia

Pacote 01.1 · Fase 01 · Auditoria em 30/11/2026 (America/Sao_Paulo).

Este documento registra evidências e planeja intervenções. Não autoriza correções, atualização de dependências, alteração de infraestrutura, publicação ou operação financeira. É a referência consolidada deste ciclo; relatórios anteriores continuam como evidência histórica, com seus respectivos escopos e datas.

## 1. Referência Git e integridade

| Referência | Estado verificado |
|---|---|
| Repositório | `https://github.com/felipe-frc/the-burger-house` |
| Branch local | `docs/simplify-official-deployment-links` |
| HEAD auditado | `feffd798ab759db23d44915df992ebcbc8c3de91` |
| `main` remota | `1b39e754545ff059d50ee595813dc5e829c33b4b`, confirmada por `git ls-remote --heads origin main` |
| Divergência | `git rev-list --left-right --count HEAD...origin/main`: `0 1`; HEAD é ancestral de main e não tem commits exclusivos |
| Conteúdo | Árvores de HEAD e main idênticas: `c7430f519d4b83f1f2d644b21fa25e29c7edc13c`; o commit adicional é o merge do PR #18 |
| Release informada | Tag local `v5.0.1` resolve para `8813caa927f00e97f74f7e14799c1f75bb430778`; não confundir essa tag com HEAD ou com main |
| Diferença desde a tag | Em HEAD, apenas `README.md` e `docs/local-checkout-return.md`: 14 inserções e uma remoção; sem mudança de código executável |

Estado inicial: `.gitignore` marcado como modificado; dois documentos não rastreados (`docs/homologacao-2026-11-16.md`, `docs/incidente-owner-azure-2026-11-16.md`) e dez imagens não rastreadas em `docs/images/`. O diff textual normalizado de `.gitignore` estava vazio, com aviso de LF/CRLF; isso não autoriza normalização. Foram registrados hashes dos 13 arquivos preexistentes para conferir sua preservação.

Não houve checkout, fetch que atualizasse refs, criação de branch, staging, commit, push, tag, PR ou merge. A referência remota foi consultada sem escrever no repositório remoto.

### Risco de deploy por operação Git

- `.github/workflows/backend-deploy.yml:9–22` executa CI em push/PR de main com filtro de caminhos e via `workflow_call`; não contém deploy.
- `.github/workflows/backend-deploy-manual.yml:3–24` exige `workflow_dispatch`, confirmação booleana, main e ambiente `Production`; usa OIDC para Azure. A existência de revisores obrigatórios nesse ambiente não foi verificada.
- `vercel.json:4` define `git.deploymentEnabled=false`, mecanismo documentado pela Vercel para desabilitar deploys Git.
- Nenhum dos três workflows possui gatilho de tag. Os arquivos examinados não mostram deploy automático em merge, push ou tag. Deploy hooks, integrações privadas e configurações externas não foram inspecionados; não se afirma ausência universal de automação.

## 2. Resumo executivo

A aplicação tem implementação funcional substancial: duas aplicações React, backend em camadas, PostgreSQL, controles financeiros, segurança Owner, criptografia e suítes automatizadas. Não há evidência que justifique reconstrução ampla ou remoção indiscriminada do legado.

O refinamento mais urgente é retirar o backend do .NET 9 sem suporte. O principal descompasso de engenharia é a distância entre verificações disponíveis e verificações exigidas no CI: PostgreSQL, navegador, acessibilidade e scanners não são gates automáticos atuais. Há uma falha reproduzível na suíte legada e documentação com afirmações vencidas.

Não foi identificado P0 confirmado. Ausência de CVEs reportadas pelos scanners não elimina o risco do runtime sem suporte. Prontidão comercial permanece condicionada a homologação externa, configuração por estabelecimento e comprovação operacional; não é inferida de testes de portfólio.

## 3. Metodologia e limites de evidência

1. Inventário de Git e configurações, consulta remota somente leitura e uso de CodeGraph antes da exploração de código indexado.
2. Inspeção de projetos, lockfiles, workflows, pontos de inicialização, validações financeiras, persistência, isolamento, autenticação e documentação versionada. README não foi usado como prova isolada.
3. Builds em diretórios novos, testes com dados sintéticos e bancos descartáveis, scanners sem instalação/atualização de pacotes e requisições públicas somente GET.
4. Separação entre resultado executado nesta auditoria, resultado histórico, comportamento demonstrado pelo código e condição externa não verificada.

As skills `web-quality-audit` e `best-practices` orientaram a coleta. A navegação pública utilizou Playwright/Chrome descartável, bloqueando métodos diferentes de GET/HEAD. Não houve envio de formulário, login remoto, checkout externo, pagamento, cobrança ou escrita em produção. Os pedidos e estados financeiros sintéticos criados pelas suítes existentes ficaram nos bancos locais de teste e em simuladores.

Evidências brutas desta execução ficam em `.test-tmp/engineering-baseline-2026-11-30/`, ignorada pelo Git: logs, TRX, relatórios npm/NuGet/Gitleaks, JSON de navegador e hashes de integridade. Não são pré-requisito para consumir este relatório e não devem ser publicados indiscriminadamente. Não foram criados backups de dados existentes. Nenhum segredo foi copiado para esta baseline.

## 4. Stack e organização efetivamente encontradas

| Camada/ferramenta | Versão/fonte real |
|---|---|
| Ambiente de execução local | Node `24.14.1`, npm `11.11.0`, SDK .NET `9.0.315`, ASP.NET Core local `9.0.17` |
| Backend | Projetos e ferramentas direcionados a `net9.0`; imagens Docker `sdk:9.0` e `aspnet:9.0` |
| EF e provider | EF Core SQLite/Design `9.0.19`; OpenAPI/Mvc.Testing `9.0.17`; Npgsql EF provider `9.0.4`, conforme `.csproj` |
| Imagens no servidor | SkiaSharp e NativeAssets Linux `4.151.2` |
| Testes .NET | xUnit `2.9.2`, Test SDK `17.12.0`, coverlet collector `6.0.2` |
| React | `19.3.1` nos três lockfiles |
| Vitrine | Vite `8.3.5`, TypeScript `7.0.2`, Tailwind `4.3.3`, MapLibre `6.16.0`, GSAP `3.15.0` |
| Owner | Vite `8.3.8`, TypeScript `7.0.2`, Tailwind `4.3.5`, Recharts `3.11.0` |
| Ferramentas da raiz | Vite `8.3.5`, TypeScript `5.9.3`, Vitest `4.1.12`, Playwright `1.64.1`, axe Playwright `4.14.0` |
| Browser / scanner | Chrome headless `158.0.8127.88`; Gitleaks `8.30.1` |
| PostgreSQL executado | `18.1`, cluster novo e exclusivamente loopback; não é medição da versão do servidor Azure |

Versões npm acima são as resolvidas nos lockfiles, não apenas intervalos dos manifests. Há três instalações/lockfiles intencionais; variações entre ferramentas não constituem vulnerabilidade por si só. Não foi feita atualização npm/NuGet, instalação global ou instalação limpa dos três pacotes nesta auditoria. A reprodução por `npm ci` foi observada também no run GitHub informado abaixo, dentro do escopo daquele run.

Estrutura comprovada:

- `frontend/`: vitrine React/Vite e assets publicados; builds oficiais partem daqui.
- `owner-ui/`: aplicação React administrativa com base `/admin/`, rotas, serviços e módulos operacionais.
- `shared/storefront/`: contratos, API client e regras compartilhadas; `src/` mantém consumidores/reexports e testes de contratos.
- `backend/BurgerHouse.Domain`: entidades e regras; `Application`: casos de uso e abstrações; `Infrastructure`: EF, privacidade, administração e PagBank; `Api`: composição, HTTP, filtros e workers. As referências de projetos seguem Domain ← Application ← Infrastructure e Api compondo as camadas.
- Quatro projetos de testes: Domain, Application, Infrastructure e Api. Ferramentas locais: HomologationFixture, OwnerRecoveryHost e RecoveryInspector.
- `scripts/`: empacotamento, verificadores e operação local. `scripts/utils.js` continua importado por `frontend/src/checkout/model.ts:16`; sua dependência de `scripts/config.js` está ativa.

## 5. Matriz das 16 áreas

Os estados medem o escopo verificável do próximo ciclo, não representam certificação integral de produção. `PARCIALMENTE CONCLUÍDA` não significa funcionalidade ausente.

| # | Área | Classificação | Evidência e refinamento necessário |
|---|---|---|---|
| 1 | Modernização da stack | PARCIALMENTE CONCLUÍDA | Frontends atuais; backend `net9.0` sem suporte. E01. |
| 2 | Arquitetura de software | CONCLUÍDA | Camadas, contratos e composição implementados atendem à instalação individual. E09 é melhoria opcional de fronteira entre frontends, sem falha funcional demonstrada. |
| 3 | Qualidade/organização do código | PARCIALMENTE CONCLUÍDA | Compilação e contratos aprovados; gates de lint/tipos incompletos e consumidores legados quebrados. E06/E07. |
| 4 | Segurança e hardening | PARCIALMENTE CONCLUÍDA | Assinatura obrigatória, autenticação, CSRF, rate limits, AES e cabeçalhos comprovados; runtime e supply chain requerem E01/E03/E04; cloud/key lifecycle em R01/R02. |
| 5 | PostgreSQL e persistência | CONCLUÍDA | Implementação do provider, migrations, constraints, TLS e recorte de testes reais locais comprovados. Automação em CI pertence às áreas 6/7 (E02); continuidade do serviço publicado continua externa (R01). |
| 6 | Testes automatizados | PARCIALMENTE CONCLUÍDA | Suítes de backend, contratos, Node e navegador existentes; E02/E03/E06/E07 impedem tratar toda a cobertura disponível como gate. |
| 7 | DevOps e CI/CD | PARCIALMENTE CONCLUÍDA | Builds/testes e deploy manual separados; faltam gates, SHA e permissões explícitas no frontend. E02/E03/E04; E10 é otimização. |
| 8 | Cloud e observabilidade | BLOQUEADA | API responde pronta e catálogo público funciona; painéis de Azure/Vercel, alertas, retenção, recursos e restauração não foram acessados. R01. |
| 9 | Integração financeira PagBank | PARCIALMENTE CONCLUÍDA | Assinatura, correlação, consulta ao provedor, transações e idempotência comprovadas por código/testes; callback externo e liberação comercial não homologados nesta execução. R03. |
| 10 | Performance/otimização | PARCIALMENTE CONCLUÍDA | Lazy loading e builds funcionam; custo de consulta de clientes cresce com histórico antes do limite. E08. Chunks de mapas grandes são oportunidade, não falha de CWV comprovada. |
| 11 | UI/UX, acessibilidade e SEO | PARCIALMENTE CONCLUÍDA | Smoke publicado, axe e testes locais; revisão manual/tecnologia assistiva e CWV de campo pendentes. `noindex` é intencional no portfólio. R04. |
| 12 | Validação funcional Owner | PARCIALMENTE CONCLUÍDA | Serviços e API reais locais exercitados; tela publicada de login e 401 comprovados. Módulos autenticados da publicação não revalidados nesta sessão. R05. |
| 13 | Documentação técnica/profissional | PARCIALMENTE CONCLUÍDA | Guias operacionais úteis; arquitetura incompleta, release e tracker desatualizados. E05. |
| 14 | Git/GitHub/governança | PARCIALMENTE CONCLUÍDA | Histórico com PRs/merges e refs coerentes; scanner e publicação local aprovados; proteção de main/revisores externos não verificados. E04/E10/R01. |
| 15 | Comercialização individual | PARCIALMENTE CONCLUÍDA | Guias já prevêem banco/API/Owner/chaves/credenciais por estabelecimento; faltam homologação externa, operação, direitos e parâmetros reais da unidade. R01/R02/R03/R06. |
| 16 | Homologação final | PARCIALMENTE CONCLUÍDA | Critérios históricos existem e esta baseline os reúne; gates locais não substituem aceite operacional/comercial externo. Seção 12. |

Resultado da matriz: duas áreas CONCLUÍDAS no escopo de implementação verificável, 13 PARCIALMENTE CONCLUÍDAS e uma BLOQUEADA quanto à validação cloud. Não foi identificada área inteiramente sem implementação que justifique `PENDENTE`. Multitenancy SaaS, Kubernetes, reescrita visual e migração de framework frontend são NÃO APLICÁVEIS ao objetivo de instalação individual; não compõem o backlog obrigatório.

## 6. Builds, testes e scanners executados

| Verificação | Resultado desta auditoria | Condições/limites |
|---|---|---|
| .NET Release | PASSOU; zero avisos e erros na execução conclusiva | `dotnet build backend/BurgerHouse.sln -c Release --artifacts-path <audit>/dotnet --ignore-failed-sources -p:NuGetAudit=false --disable-build-servers -m:1`; restore em artefatos próprios, sem migração de banco |
| Suíte .NET padrão | 743 aprovados: Domain 142, Application 49, Infrastructure 310, Api 242 | `dotnet test ... -c Release --no-build --no-restore --artifacts-path <audit>/dotnet --filter FullyQualifiedName!~ExternalSandboxCheckoutTests --logger trx -m:1`; SQLite descartável; teste externo EXCLUÍDO, não contado como skip/pass |
| PostgreSQL | 162/162: Infrastructure 74 e Api 88; cluster encerrado com sucesso | Seleção de oito classes com `TBH_POSTGRES_FLOW` em `tbh_migration_lab`, cluster novo 18.1; sem PagBank externo; não equivale a executar todos os testes da solução em PostgreSQL; os casos sobrepõem a execução SQLite |
| Vitest raiz | 42/42, oito arquivos | `npm test`, configuração efetivamente selecionada `vitest.config.ts`; primeira tentativa 40/42 por restrição de loopback; repetição com loopback passou |
| Vitrine | 30/30 | `npm run test:frontend` |
| Owner unitários | 72/72 | `npm --prefix owner-ui test` |
| Tipos | PASSOU nas duas aplicações | `npm run typecheck`; `npm --prefix owner-ui run lint`; ambos chamam `tsc --noEmit`, não ESLint |
| Builds web e pacote | PASSOU | Helper existente `tests/build-isolated-package.mjs`: dois builds Vite, `package-official-frontend.mjs` e `verify-built-output.mjs`; origem sintética `https://api.invalid`, chave pública de mapa de fixture, saídas novas; nenhuma publicação |
| Playwright integração | Execução completa: 99 aprovados, 18 ignorados e um timeout; repetição dirigida: 1/1 PASSOU | Config `playwright.integration.config.ts`, desktop e mobile; pacote isolado, fixtures de API. Timeout em navegação inicial mobile do cenário local sandbox. Reteste `--project=mobile --grep 'local sandbox keeps store tab' --workers=1` passou em ~6 s. A execução completa original terminou não zero e não foi reclassificada como verde |
| Playwright Owner | 104/104, zero falhas ou skips | Config `playwright.owner.config.js`; fixtures de API, sem autenticação remota; duração ~302 s |
| Vitest legado completo | FALHOU: 16 arquivos passaram e dois falharam; 170 testes passaram e um falhou entre 171 contabilizados | `node node_modules/vitest/vitest.mjs run --config vitest.legacy.config.ts`; um dos arquivos falha na coleta, portanto não está representado como teste falho adicional; E06 |
| Políticas estáticas | 10/10 | `node --test tests/publication-policy.test.mjs tests/homologation-static.test.mjs tests/portfolio-checkout-policy.test.mjs` |
| npm audit | Zero advisories nos três escopos | `npm audit --prefix <raiz|frontend|owner-ui> --json`; inclui devDependencies; consulta atual, sem `fix` |
| NuGet audit | Zero pacotes vulneráveis reportados nos oito projetos da solução | `dotnet list backend/BurgerHouse.sln package --vulnerable --include-transitive --format json`, código de saída 0; não é scanner do SO ou do runtime |
| Gitleaks | Zero achados em 216 commits; aproximadamente 6,69 MB | `gitleaks git --log-opts=--all --redact=100 --config .gitleaks.toml`; refs disponíveis no clone, sem afirmar cobertura de refs remotas não buscadas ou todos os arquivos locais privados |
| Política de publicação | 780 entradas do índice, zero bloqueadores | `python scripts/check-publication.py --history`; não substitui revisão humana de imagens, direitos e conteúdo privado |

Limitações de ambiente foram tratadas como tais: a primeira compilação no sandbox terminou sem diagnóstico útil e a repetição isolada fora dele passou; falhas iniciais de fetch no Vitest desapareceram com loopback. O primeiro launcher descartável PostgreSQL precisou de correção de espera de processo; essa tentativa não executou testes. Nenhum desses eventos foi classificado como defeito da aplicação.

Evidência remota independente: GitHub Actions run [46409413252](https://github.com/felipe-frc/the-burger-house/actions/runs/46409413252), associado ao HEAD, `Official storefront`, job `quality` concluído com sucesso. O conector retornou sucesso das três instalações `npm ci`, typecheck da vitrine, Vitest raiz, testes Node dos dois frontends, dois builds e upload. A consulta usada retorna runs de pull request; não representa inventário de todos os runs de push, deploys ou histórico completo do backend.

### Publicação: leitura e acessibilidade

| Alvo | Resultado observado |
|---|---|
| Site oficial `/` | HTTP 200; CSP, HSTS, nosniff, DENY e Referrer-Policy presentes |
| `/admin/` | HTTP 200; `no-store`, `noindex, nofollow`, CSP administrativa e cabeçalhos de proteção |
| `/api/products` na Vercel | HTTP 200; JSON, `no-store, private`; corpo não registrado nesta baseline |
| `/api/admin/auth/me` anônimo | HTTP 401, comportamento esperado; nenhuma tentativa de senha |
| API Azure `/health/ready` | HTTP 204; header CORS permite a origem oficial |
| API Azure `/api/products` | HTTP 200; CORS para `https://theburgerhouse.vercel.app` confirmado |
| `/health/ready` na Vercel | 404; esse caminho não é o health endpoint da API Azure, não foi classificado como falha de banco |
| `robots.txt` e `sitemap.xml` | 200 com bloqueio global de crawling; sitemap 404. Compatível com portfólio `noindex`, não é defeito SEO neste escopo |

Chrome 158, headless, movimento reduzido, perfis novos, sem CPU/rede artificialmente limitadas: home em `1440×900` e `390×844`; login em `1440×900`. Axe com tags WCAG 2 A/AA, 2.1 AA e 2.2 AA: zero violações automáticas nos três estados; home tem resultados `incomplete` para contraste e ARIA que exigem revisão humana. Sem overflow horizontal ou exceção JavaScript observada. O único HTTP >=400 no navegador foi o 401 esperado de sessão anônima. Isso não aprova telas não visitadas, leitor de tela, contraste de todos os estados ou todos os critérios WCAG.

Não foram executados Lighthouse, medição CrUX/RUM, benchmark de banco ou teste de carga. Tempos de navegação de uma sessão não foram tratados como Core Web Vitals de campo. A instabilidade de navegação mobile observada e não reproduzida no reteste deve ser acompanhada ao promover o browser a gate (E03); não comprova defeito de regra financeira nem justifica aumentar timeouts sem diagnóstico.

## 7. Apontamentos externos: decisão por evidência

| Apontamento | Decisão | Fundamentação |
|---|---|---|
| .NET 9 fora de suporte | COMPROVADO | `net9.0`, CI `9.x`, Docker 9; política Microsoft atual: fim em 10/11/2026. E01. |
| Ausência de PostgreSQL nos testes | REFUTADO | `backend/TestSupport/PostgresLab.cs:6–23`, uso em oito classes e execução local real desta auditoria. Não se aplica a todos os testes. |
| Ausência de PostgreSQL no CI | COMPROVADO | Workflow backend não provisiona PostgreSQL nem define `TBH_POSTGRES_FLOW`; helper retorna null sem essa variável e suites selecionadas usam SQLite. E02. |
| Workflows não cobrem toda a validação | COMPROVADO | Inventário da seção 8 e E03/E07; builds/testes que realmente rodam foram preservados na avaliação. |
| Playwright e axe automatizados no CI | REFUTADO quanto à presença no CI | Dependência e specs existem; workflows não os invocam. Existe automação local, portanto não há ausência total de testes browser/a11y. |
| Gitleaks e auditorias de dependências automatizados no CI | REFUTADO quanto à presença no CI | Scanner/configuração/documentação existem; três workflows não invocam scanners. A execução local atual não os transforma em gate. |
| Permissões excessivas e Actions por tags | PARCIALMENTE COMPROVADO | Tags `@v4`, `@v2`, `@v3` comprovadas; frontend omite `permissions`. Backend tem `contents:read`, deploy restringe OIDC ao job pertinente. Default remoto do token frontend não foi consultado. E04. |
| Execuções duplicadas de CI | PARCIALMENTE COMPROVADO | Frontend aceita push em feat/fix/etc e PR de main, possibilitando dois runs por atualização de PR. Não se mediu a frequência efetiva ou gasto duplicado. E10. |
| Arquivos legados na raiz | COMPROVADO quanto à presença; descarte genérico REFUTADO | `src/`, `scripts/`, `privacy.html` e configs têm consumidores. `output.css` existe localmente, está ignorado e não é arquivo versionado. |
| Múltiplas configs Vitest/Playwright | COMPROVADO quanto à presença | Quatro Vitest e três Playwright; suítes de contrato, legado, diagnóstico histórico e browser têm escopos distintos. Duplicidade de arquivo não prova duplicidade de execução. |
| Legado sem dependentes | REFUTADO como generalização | `frontend/src/checkout/model.ts:16` importa utilitário da raiz; `tests/privacy.test.js:15` lê `privacy.html` da raiz; E06 mostra outros consumidores ainda ativos. |
| HomologationSafety perigoso por existir | REFUTADO no código examinado | Valida banco/caminhos, listener e URL sandbox; chamado para Homologation. Deve ser preservado e testado, não excluído. |
| PortfolioSandbox disponível em Production | REFUTADO no código examinado | `PortfolioSandbox.cs:15–18` rejeita opt-in fora de Homologation; ausência de opt-in não faz a sondagem externa. |
| OwnerDashboardPreview disponível em Production | REFUTADO no código examinado | `OwnerDashboardPreview.cs:13–26` exige Development, loopback, SQLite descartável e rejeita reparse points. |
| Bypass de assinatura PagBank | REFUTADO na referência auditada | `PagBankWebhooksController.cs:57–62` ignora a opção legada de unsigned para autorização e sempre chama o validador. Falta de assinatura retorna false em `PagBankWebhookSignatureValidator.cs:130–136`. Não se enviou webhook à produção. |
| Demonstração frontend ativa por flag pública em Production | REFUTADO no código examinado | `ownerShowcase.ts:7–9` exige DEV e hostname local; `adminHttp.ts:35–40` repete a condição DEV. Artefato production e login publicado não apresentaram bypass. |
| Ausência de persistência Data Protection | REFUTADO como afirmação de código; publicação NÃO VERIFICÁVEL | `AdminSecurity.cs:71–79` suporta diretório persistente e DPAPI Windows. Path, ACL, proteção Linux, volume e continuidade pós-restart na nuvem não foram verificados. R02. |
| Segredos/ausência de AES-256-GCM | REFUTADO quanto à ausência do controle; nuvem NÃO VERIFICÁVEL | Chave Base64 de 32 bytes, nonce aleatório de 12, tag de 16, AAD por campo e testes reais. Não se leu user-secrets, `.env.local`, perfil DPAPI ou conteúdo do keyring. Scanner sem achados não prova configuração de cofre. |
| ARCHITECTURE.md insuficiente | PARCIALMENTE COMPROVADO | 25 linhas úteis sobre frontend/build/ensaios; falta detalhamento de camadas backend, trust boundaries, dados, workers, operação e ADRs. E05. |
| README extenso/redundante/desatualizado | PARCIALMENTE COMPROVADO | 557 linhas, sobreposição de arquitetura/controles e label de última tag incorreto em `:508`. Extensão não é defeito por si só; números de testes datados não são fraude nem evidência atual. E05. |
| Referências a releases anteriores são defeito | REFUTADO como regra geral | Histórico é útil; problema específico é chamar v5.0.0 de última tag quando v5.0.1 existe. `Release 1.0` do ambiente local tem outro escopo, que deve ser explicitado. |
| Histórico Git desorganizado exige reescrita | NÃO VERIFICÁVEL como juízo geral; sem justificativa para intervenção | Há PRs/merges e mensagens descritivas. Nenhum bloqueio no checker/Gitleaks local; saneamento amplo não foi indicado. Rulesets/revisões obrigatórias não foram consultados. |
| Documentação, código e publicação consistentes | PARCIALMENTE COMPROVADO | Health/CORS/login/headers coerentes com implementação. Tracker e defaults de configuração contêm informação antiga; ambiente remoto pode sobrescrever defaults. E05 e R01, sem inventar falha de produção. |

## 8. Cobertura real dos workflows e análise estática

| Workflow | Gatilhos | O que executa | Limites |
|---|---|---|---|
| `frontend-ci.yml` | push main/feat/fix/refactor/feature/chore; PR main | Node 24; três `npm ci`; tipos vitrine; Vitest raiz; Node vitrine/Owner; dois builds; artefato da vitrine | Sem tipos Owner, ESLint, testes de políticas, browser/axe, scanners, verificador do pacote combinado ou coverage; sem `permissions`/`concurrency` explícitos |
| `backend-deploy.yml` | push main e PR main filtrados por backend/arquivo do CI; `workflow_call` | .NET 9; restore, build Release, test, publish, upload | Sem serviço/variável PostgreSQL, scanners ou limiar de coverage; não publica no Azure |
| `backend-deploy-manual.yml` | dispatch com confirmação | Chama backend CI e deploya artefato via OIDC, somente main/Production | Não herda quality do frontend; proteção/revisores do ambiente não inspecionados; editar este arquivo isoladamente não corresponde ao filtro de caminhos do backend CI |

`eslint.config.js` existe com regras TypeScript/React/hooks, mas `npm run lint` e `typecheck` da raiz encaminham para `frontend` e o script `lint` de cada app é apenas `tsc --noEmit`. Não se afirma que ESLint foi executado. Não há `global.json`, `Directory.Build.props`, `.editorconfig` ou lock NuGet versionados encontrados no inventário; isso é escolha de reprodutibilidade a avaliar, não falha automática de build.

`vitest.config.js:5–18` contém thresholds de coverage para `scripts/**/*.js`; o `npm test` observado usou `vitest.config.ts:7–11`, focado em `src` com jsdom. O CI não habilita coverage. `vitest.legacy.config.ts` seleciona `tests/**/*.test.js`; `vitest.pagbank-reuse.config.ts` é diagnóstico histórico explícito. Playwright padrão (`tests/e2e/*.e2e.js`), integração (`tests/integration`) e Owner (`owner-react.*.spec.js`) não são suítes intercambiáveis. A configuração Playwright padrão desliga o webServer sob CI e precisa de preparação explícita se for promovida a gate.

## 9. Problemas comprovados e critérios de aceite

Prioridades: P0 = incidente crítico confirmado; P1 = resolver antes da próxima liberação técnica/comercial relevante; P2 = refinamento planejado; P3 = melhoria de manutenção. Gravidade descreve impacto, independentemente de esforço. Estimativas são horas de trabalho concentrado, não prazo contratual nem previsão de tokens.

### E01 — P1 · Alta · Backend fora de suporte

- **Evidência:** `.csproj` em `backend/` usam `net9.0`; `.github/workflows/backend-deploy.yml:38` usa `9.x`; `Dockerfile:3,20` usa imagens 9. Política Microsoft consultada em 30/11 encerra suporte .NET 9 em 10/11/2026; .NET 10 é LTS suportado até 14/11/2028.
- **Impacto/escopo:** portfólio e comercial ficam sem servicing regular do runtime; não foi demonstrado exploit ou CVE específico.
- **Correção:** migrar de forma coordenada SDK/TFMs, ASP.NET/OpenAPI/Mvc.Testing, EF SQLite/Design e provider Npgsql compatível; revisar breaking changes e ferramentas/containers/CI. Não basta alterar somente o TFM. Não há motivo demonstrado para refazer migrations ou regras.
- **Dependências/complexidade:** SDK 10 disponível no ambiente futuro (há runtimes, mas não SDK 10 instalado neste host), compatibilidade do host Azure e execução PostgreSQL/SQLite; média; 8–16 h mais homologação.
- **Aceite:** builds e suítes relevantes nos dois providers passam em .NET 10; artefato inicia em ambiente isolado com schema existente, preserva criptografia/tokens e não aplica migration inesperada; CI/container/runtime documentados em versão suportada. Deploy continua sendo etapa autorizada separadamente.

### E02 — P1 · Alta para comercial, média para portfólio · PostgreSQL não é gate do CI

- **Evidência:** `.github/workflows/backend-deploy.yml:24–50` não cria serviço PostgreSQL; `backend/TestSupport/PostgresLab.cs:8–11` retorna null quando falta `TBH_POSTGRES_FLOW`; `TestDatabase.cs:18–20` aceita fallback SQLite.
- **Impacto:** CI verde pode não exercitar traduções SQL, constraints, concorrência e migrations do provider usado operacionalmente. Não há ausência de implementação PostgreSQL.
- **Correção:** adicionar job PostgreSQL isolado usando o helper existente, porta/DB de laboratório e chave de teste sintética; exigir que o job falhe se o provider não for realmente selecionado. Manter testes rápidos SQLite.
- **Dependências/complexidade:** infraestrutura de serviço local no runner e filtro explicitamente documentado; média; 4–8 h.
- **Aceite:** PR de backend executa e registra o recorte PostgreSQL com conexão ao banco de teste; indisponibilidade desse serviço reprova o job, sem fallback silencioso; nenhum segredo/endpoint de produção necessário.

### E03 — P1 · Média/alta · Gates de navegador e scanners ausentes

- **Evidência:** os três workflows não invocam Playwright, axe, Gitleaks, `npm audit` ou auditoria NuGet; specs/configurações/scanner já existem e foram exercitados localmente.
- **Impacto/escopo:** regressões de jornada, acessibilidade, exposição conhecida de segredo e advisories podem passar pelos gates atuais; relevante nos dois perfis.
- **Correção:** promover um recorte confiável de integração/Owner/axe e scanners existentes a jobs explícitos. Adaptar browser channel do runner em vez de supor que Chrome local está instalado. Arquivar relatórios e manter dependências externas reais fora do CI padrão.
- **Dependências/complexidade:** distinguir fixtures de homologação externa, resolver E06 apenas para o recorte legado que for mantido; média; 6–12 h.
- **Aceite:** falha deliberada de contrato/a11y no recorte e fixture de detecção de segredo/advisory demonstram gate bloqueante em ensaio isolado; jobs não criam pagamento nem dependem de sessão privada; artefatos registram resultado/skip sem mascará-los.

### E04 — P2 · Média · Supply chain e permissões de Actions incompletas

- **Evidência:** `frontend-ci.yml:11–12,29`, `backend-deploy.yml:33,36,53` e manual `:32,37,45` usam tags mutáveis; frontend não declara `permissions`. Backend e deploy já limitam permissões por job.
- **Impacto:** menor imutabilidade da cadeia de execução e dependência do default remoto de token. Permissão excessiva efetiva não foi demonstrada.
- **Correção:** fixar Actions externas em SHA completo revisado, preservar comentário de versão e estabelecer atualização controlada; frontend com `contents: read`; manter `id-token: write` apenas onde necessário. Incluir mudanças dos workflows pertinentes na validação de PR.
- **Dependências/complexidade:** confirmar SHAs no repositório oficial e política de manutenção; baixa; 2–4 h.
- **Aceite:** Actions externas imutáveis; permissões mínimas explícitas; PR que modifica o workflow manual executa validação estática/CI pertinente; deploy permanece manual, confirmado e restrito.

### E05 — P2 · Média · Documentação sem uma visão atual consistente

- **Evidência:** `README.md:508` chama v5.0.0 de última tag; v5.0.1 existe. `docs/OWNER-INTEGRATION-TRACKER.md:71` descreve Estoque/Equipe sem persistência e Agenda local, enquanto `AdminStockService`, `AdminAgendaService`, `TeamContracts`, controllers e testes já implementam esses contratos. `ARCHITECTURE.md:1–25` é concentrado no frontend e `:25` ainda condiciona reprodução ao versionamento futuro.
- **Impacto:** onboarding e revisão podem planejar trabalho já concluído ou confundir release do produto, ambiente local e evidência histórica.
- **Correção:** atualizar os documentos existentes, rotular relatórios históricos e resumir o README com links para arquitetura/operação/testes; registrar fluxo de dados, pagamentos, segurança, workers e instalação individual no ARCHITECTURE. Não apagar histórico nem criar outro relatório equivalente.
- **Dependências/complexidade:** referência Git e decisões desta baseline; baixa/média; 4–6 h.
- **Aceite:** versão corrente corretamente identificada; tracker distingue implementado/validado/externamente pendente; comandos e diretórios existem no clone; documentação não anuncia verificações não executadas; README evita duplicar guias inteiros.

### E06 — P2 · Média · Suíte legada depende de renderer SSR retirado

- **Evidência:** `scripts/render-built-page.mjs:1` importa `.vercel/output/functions/__server.func/index.mjs`; `tests/storefront-html.js:5–6` o executa; `tests/privacy.test.js:8` e `tests/hero-transition.test.js` o consomem. O build atual empacota arquivos estáticos (`scripts/package-official-frontend.mjs:17–24`), sem aquela função. Execução registrou `ERR_MODULE_NOT_FOUND` nos dois arquivos.
- **Impacto:** `npm run test:legacy` não é reproduzível com o artefato oficial atual. Não foi demonstrada falha do checkout ou da página publicada de privacidade.
- **Correção:** adequar o helper ao pacote estático e aos comportamentos ainda relevantes; confirmar a cobertura equivalente já existente antes de aposentar algum cenário em intervenção futura. Preservar módulos da raiz com consumidores.
- **Dependências/complexidade:** mapa de consumidores e build temporário existente; baixa/média; 2–4 h.
- **Aceite:** comando legado documentado funciona a partir do build oficial novo sem SSR retirado; testes preservados verificam comportamento atual; nenhuma dependência ativa é removida por nome/idade do arquivo.

### E07 — P2 · Média · Análise estática/coverage anunciada pela configuração não constitui gate

- **Evidência:** `frontend/package.json:10` e `owner-ui/package.json:12` chamam apenas tsc; frontend CI não chama tipos Owner. `vitest.config.js:5–18` tem thresholds, mas o runner observado seleciona `.ts` e o CI não habilita coverage.
- **Impacto:** violações de hooks/lint e erros de tipos exclusivos do Owner podem escapar; não há percentual atual de cobertura demonstrado.
- **Correção:** separar nomes `lint`/`typecheck`, habilitar ESLint no código mantido sem impor reformatação visual, incluir tipos Owner e definir configuração explícita da suíte de contratos. Decidir cobertura por módulos de risco, sem exigir percentual global arbitrário.
- **Dependências/complexidade:** resolver o escopo dos testes mantidos e contabilizar possíveis erros reais antes de tornar o gate obrigatório; média; 3–6 h.
- **Aceite:** CI demonstra lint e tipos dos dois frontends; teste inválido de hooks/tipos reprova; comando default tem configuração inequívoca; relatório de coverage só é anunciado se de fato gerado e com escopo declarado.

### E08 — P2 comercial / P3 portfólio · Média · Materialização de clientes antes de limitar resultados

- **Evidência:** `backend/BurgerHouse.Infrastructure/Admin/AdminService.cs:54–83` materializa com `ToListAsync` os pedidos elegíveis, incluindo dados pessoais decifrados; só depois agrupa/filtra e aplica `Take(100)`.
- **Impacto:** memória/CPU e volume materializado crescem com o histórico elegível, apesar de resposta limitada. Latência excessiva em produção NÃO foi medida.
- **Correção:** medir com dados sintéticos representativos; restringir janela/projeção e paginar por identidade mantendo o contrato. Avaliar indexação cega apenas se a medição justificar e com revisão da exposição introduzida. Sem migration neste pacote.
- **Dependências/complexidade:** definição de volume por unidade, preservação do agrupamento por identidade e semântica de busca; média; investigação 2–4 h, ajuste provável 4–8 h.
- **Aceite:** teste representativo registra número de linhas consultadas, memória e p95 antes/depois; resposta não perde compras nem une pessoas homônimas; limite de materialização cresce de forma controlada com a página/janela acordada. Budget numérico deve ser acordado após medir.

### E09 — P3 · Baixa · Acoplamento entre aplicações de apresentação

- **Evidência:** `owner-ui/src/components/orders/DeliveryTrackingModal.tsx:7` importa componente interno de `frontend/src/components/DeliveryTrackingMap.tsx`.
- **Impacto:** build/refino do Owner depende da árvore privada da vitrine. Os builds atuais passam; não é falha funcional.
- **Correção:** quando esse componente precisar mudar, mover somente a unidade compartilhável e dependências necessárias para `shared/`, preservando apresentação. Não aproveitar para reconstruir mapas/design.
- **Dependências/complexidade:** tipos, CSS e worker MapLibre, dois builds e smoke das duas telas; baixa/média; 2–4 h.
- **Aceite:** aplicações consomem módulo compartilhado sem import de árvore interna uma da outra; aparência, consentimento e comportamento de mapa preservados.

### E10 — P3 · Baixa · Gatilhos frontend podem repetir trabalho de PR

- **Evidência:** `frontend-ci.yml:3–6` aceita push de branches feat/fix/refactor/feature/chore e PR de main, sem concurrency. Sobreposição é demonstrável; incidência real de runs duplicados não foi contabilizada.
- **Impacto:** possível consumo de minutos e tempo de feedback adicional, sem defeito funcional.
- **Correção:** escolher política de push/PR e cancelamento de execuções obsoletas sem perder validação pré-PR. Não combinar cegamente com backend, que tem filtro/uso reutilizável distintos.
- **Dependências/complexidade:** política de contribuição e visibilidade dos checks obrigatórios; baixa; 1–2 h.
- **Aceite:** um PR atualizado recebe o conjunto de checks pretendido, execuções obsoletas são canceladas conforme política e branches fora de PR mantêm a cobertura definida.

## 10. Controles a preservar e riscos ainda não comprovados

### Controles existentes

- PagBank: assinatura ECDSA/SHA-256 sobre corpo original; duas codificações verificadas; limite 256 KiB; cache sincronizado e refresh limitado. Flag legada unsigned não autoriza payload.
- `ProcessPaymentWebhookHandler.cs:77–145,147–196`: consulta efetiva ao provedor, valida identidade, referência, valor/moeda/método; aplica mudança em transação. Não confia no retorno do navegador para confirmar pagamento.
- Criação/reuso de checkout e reconciliação possuem testes; não substituir por integração financeira simulada em produção.
- Owner: cookie HttpOnly/Secure/SameSite Strict, CSRF, sessão revogável em banco, autorização por role, rate limiting e tratamento de falhas; encaminhamento de proxy possui validações explícitas.
- AES-256-GCM: `AesGcmPersonalDataProtector.cs:15–71`, chave de 32 bytes, nonces independentes, AAD por campo, validação de tag, limpeza de plaintext temporário e diagnóstico sem valor sensível. Leitura compatível de valores anteriores sem prefixo não significa escrita nova sem criptografia.
- PostgreSQL: `PostgresContext.cs:14–19` exige TLS VerifyFull fora dos ambientes legados e desabilita diagnósticos sensíveis; startup verifica histórico de migrations e colunas/índices em vez de migrar automaticamente Production (`Program.cs:347–355`).
- Isolamento demonstrativo backend e frontend, bloqueio de HTTP externo no Owner preview e injeção explícita de artefatos de teste.
- Build Output API exige origem HTTPS sem credenciais e diretório vazio; verificador impede mistura de gerações e inclusão de bancos/chaves.
- Políticas de privacidade/consentimento e `noindex` do portfólio; controles não devem ser removidos para elevar score de SEO.

### Dependências externas e riscos condicionais

| ID | Condição/risco | O que falta e aceite objetivo |
|---|---|---|
| R01 | Configuração cloud e continuidade não auditadas | Acesso de leitura a Azure/Vercel/GitHub para comprovar recursos, deploy hooks, proteção de main/Production, identidade, TLS/rede/roles/pool, logs/alertas/health check configurado, retenção e restauração. Health 204 prova disponibilidade naquele instante, não RPO/RTO. Ensaio de restauração depende de autorização futura; não criar backup aqui. |
| R02 | Persistência/proteção/rotação de chaves na operação | Suporte de arquivo/DPAPI existe. Confirmar volume, ACL e proteção at-rest Linux, separação da chave AES, referência ao cofre e recuperação por estabelecimento; provar em homologação que restart mantém decrypt/tokens previstos e que rotação preserva leitura histórica. O envelope AES v1 não implementa por si só um ciclo multichave. Não trocar chaves existentes durante a auditoria. |
| R03 | PagBank externo/comercial não homologado nesta sessão | Relato histórico registra checkout sandbox, mas esta auditoria excluiu o teste externo. Futuro pacote autorizado precisa comprovar retorno, webhook externo assinado, repetição e reconciliação, Pix/cartão/recusa e identidade da conta; pagamento real exige autorização própria. Nenhuma alegação de falha externa confirmada. |
| R04 | Acessibilidade completa e desempenho de campo não medidos | Revisar contraste/ARIA incompletos, teclado, leitor de tela, estados autenticados, dispositivos reais e dados CrUX/RUM quando disponíveis. Medir mapas lazy, não tratar warning de chunk como LCP/INP ruim. Build: LocationMap ~1,09 MB / ~295 kB gzip; DeliveryTrackingMap ~1,08 MB / ~294 kB gzip. |
| R05 | Painel Owner publicado autenticado não revalidado | Nenhuma credencial ou sessão autenticada foi fornecida; a consulta ao serviço de sessões do computador expirou. Testes com fixtures e API local não provam os 12 módulos da publicação. Aceite: revisão autorizada somente leitura dos módulos com sessão válida e sem registrar PII. |
| R06 | Comercialização individual requer dados e operação reais | Guias já determinam isolamento de banco/API/chaves/Owner/credenciais. `appsettings.json` mantém RequestsEnabled=false e identificações de privacidade vazias; minutas de `frontend/public/{privacy,terms,cancellation}.html` indicam campos pendentes. Isso é compatível com demonstração. Validar titularidade/ativos/licença, parâmetros por unidade, responsável, suporte, retenção, horários/taxas e homologação operacional antes de venda. Não se emite parecer jurídico nem se exige multitenancy. |

Defaults versionados de CORS/redirect em `backend/BurgerHouse.Api/appsettings.json` ainda citam domínio anterior e `AllowedHosts=*`. A leitura pública confirmou CORS correto na API atual; variáveis remotas podem sobrescrever o arquivo. Revisar documentação/defaults seguros no pacote operacional, sem afirmar vulnerabilidade implantada ou divergência real de retorno não testado.

## 11. Pacotes consolidados e sequência recomendada

Estimativas abaixo incluem implementação, revisão e verificações direcionadas, com incerteza inerente ao ambiente. São propostas de branches/commits; nada foi criado ou autorizado para execução.

| Ordem/pacote | Conteúdo e dependências | Branch sugerida | Commits atômicos propostos | Executor adequado | Esforço |
|---|---|---|---|---|---|
| 01.2 — backend suportado e contrato PostgreSQL | E01 + E02; usar os testes reais existentes para proteger a migração; nenhuma mudança de produto/migration presumida | `codex/chore/dotnet10-postgres-gate` | `build(backend): target supported .NET 10 stack`; `ci(backend): enforce isolated PostgreSQL contract tests`; `docs(backend): record supported runtime requirements` | Codex; mantenedor valida host e autoriza eventual deploy depois | 12–24 h |
| 01.3 — gates de qualidade e governança | E03/E04/E06/E07/E10; reaproveitar pipeline/testes, ajustar helper estático e evitar somar suítes sobrepostas; pode ser preparado em paralelo lógico a 01.2, mas merge após checks integrados | `codex/ci/quality-and-supply-chain` | `test(legacy): use current static artifact`; `ci(frontend): enforce lint types browser and axe`; `ci(security): add secret and dependency gates`; `ci(actions): pin SHAs and narrow permissions`; `ci: cancel superseded runs` | Codex | 12–20 h |
| 01.4 — documentação coerente | E05; atualizar README, ARCHITECTURE e tracker existentes; referenciar esta baseline e resultados finais dos pacotes anteriores | `codex/docs/engineering-current-state` | `docs(architecture): describe data and trust boundaries`; `docs(project): reconcile release and validation status` | Codex; revisão editorial do mantenedor | 4–6 h |
| 01.5 — homologação operacional individual | R01/R02/R03/R05/R06; requer acesso/autorizações externas, sem alteração de identidade visual; separar cloud, segurança de chaves e financeiro em operações revisáveis | `codex/docs/individual-operation-acceptance` inicialmente; código somente se evidência exigir | `docs(operations): record verified deployment and recovery gates`; correções específicas apenas após diagnóstico | Mantenedor + Codex para evidências/configuração revisada; responsável financeiro/jurídico quando pertinente | 8–16 h técnicas, mais espera/acessos e ensaios autorizados |
| Posterior — desempenho e fronteiras compartilhadas | E08 e, quando pertinente, E09; primeiro medir, depois ajustar consulta/módulo pontualmente | `codex/perf/owner-customer-query`; `codex/refactor/shared-delivery-map` | `perf(owner): bound customer materialization`; `refactor(map): share delivery map module` | Codex; Antigravity adequado à inspeção visual/teclado em múltiplos dispositivos e à comparação da identidade preservada | 6–12 h para E08; 2–4 h opcionais para E09 |

Faixa total dos pacotes 01.2–01.5: 36–66 h técnicas, sem somar novamente as estimativas individuais dos achados. Não é cronograma garantido; acesso cloud e homologação externa podem aumentar espera. E08/E09 são adicionais condicionais. A migração .NET 10 é o próximo pacote recomendado pela urgência do suporte; o gate PostgreSQL acompanha a mudança para impedir uma migração validada apenas em SQLite.

Antigravity é uma indicação de perfil de trabalho, não confirmação de integração/ferramenta disponível nesta sessão. Seu trabalho recomendado é validar UX, teclado, contraste, dispositivos e documentar evidências; alterações de CSS/componentes/layout não estão autorizadas por este pacote nem implícitas nessa indicação.

Custos: execução local com ferramentas já instaladas e jobs PostgreSQL descartáveis não exigem novo serviço. GitHub Actions/artifacts podem consumir franquia/minutos e armazenamento, conforme visibilidade/plano. Azure, banco, Key Vault, logs/alertas e sandbox externo dependem da conta/retensão/volume; consultar preços somente quando houver desenho e autorização de contratação. RUM próprio e logs existentes devem ser avaliados antes de comprar APM. Direitos de assets e revisão jurídica podem ter custo comercial separado. Nenhum custo foi contratado e nenhum preço ou consumo de tokens foi inventado.

Trabalhos descartados do backlog obrigatório: reimplementar PostgreSQL; reintroduzir segurança de webhook já existente; recriar isolamento de demonstração; apagar `src`/`scripts`/configs por idade; reconstruir UI; unificar todos os manifests sem benefício medido; adotar SaaS multi-tenant/infraestrutura de orquestração; remover histórico Git ou relatórios antigos só por conterem referências anteriores.

## 12. Critérios objetivos de homologação final

### Engenharia/portfólio

- [ ] E01 resolvido com runtime suportado e testes de compatibilidade sem alteração de regras/identidade.
- [ ] CI exige PostgreSQL real, contratos, tipos/lint das duas aplicações, recorte browser/axe e scanners com artefatos identificados por SHA.
- [ ] Suíte legada documentada funciona com build oficial atual; não há falso pass por ausência do provider ou por testes não coletados.
- [ ] Política de deploy manual e proteção de dados preservadas; segredos/arquivos privados fora da publicação.
- [ ] README, ARCHITECTURE e tracker consistentes com a release e os resultados executados.
- [ ] Limites de acessibilidade/performance documentados; nenhuma alegação universal baseada em axe ou smoke parcial.

### Comercial por estabelecimento — adicional, não concluído nesta auditoria

- [ ] Banco, role runtime, migração autorizada, API, Owner, cofre/keyring e credenciais de pagamento independentes por unidade; restore e RPO/RTO aceitos e demonstrados em ambiente autorizado.
- [ ] Logs/alertas e prontidão configurados no host; capacidade de pool, concorrência de workers/login e isolamento compatíveis com a quantidade real de instâncias.
- [ ] Jornada financeira externa homologada pelo responsável, com assinatura obrigatória, repetição segura, retorno, recusa e reconciliação; nenhum pagamento real presumido a partir de sandbox.
- [ ] Painel publicado autenticado revisto em todos os módulos; falhas de API/CSRF/sessão, filtros/períodos e permissões documentadas.
- [ ] Parâmetros do estabelecimento, suporte, identificação/privacidade, retenção, direitos de uso e aceite comercial definidos; `noindex` público só muda se o objetivo deixar de ser demonstração, enquanto Owner permanece não indexável.
- [ ] E08 medido para volume real e refinado se exceder budget acordado; funcionalidade do cliente não perde histórico nem mistura identidades.

## 13. Encerramento e arquivos

Não havia baseline consolidada equivalente entre os documentos versionados examinados. Este arquivo é o único documento novo proposto para o pacote; reutiliza links e achados dos guias existentes sem duplicar sua implementação. Nenhum README, workflow, fonte de aplicação, CSS, dependência, migration ou infraestrutura foi alterado.

Conferência de integridade: os 13 arquivos preexistentes mantêm seus hashes SHA-256, sem divergências. A única adição documental rastreável desta auditoria é `docs/engineering/BASELINE.md`; o status anterior de `.gitignore` e dos 12 arquivos não rastreados foi preservado. HEAD e branch permanecem nas referências iniciais, sem arquivos staged. Nenhum arquivo existente foi excluído. Logs/scripts de execução e clusters sintéticos permanecem apenas no diretório ignorado de auditoria; não integram a mudança documental nem constituem backups. Os dois clusters PostgreSQL novos usados na preparação/coleta foram encerrados; não há autorização para iniciar serviços persistentes.

Conclusão dos ensaios: backend 743/743, recorte PostgreSQL 162/162, Owner E2E 104/104, Vitest raiz 42/42, Node vitrine 30/30, Node Owner 72/72 e políticas 10/10. Esses números não devem ser somados como testes únicos, pois providers e algumas jornadas se sobrepõem. A suíte legada completa permanece reprovada (E06); a integração completa registrou um timeout mobile e o reteste exclusivo desse caso passou. Nenhuma aprovação universal de CI, produção, acessibilidade ou operação comercial é atribuída por esta baseline.

## 14. Referências primárias e documentos existentes

- [Política Microsoft de suporte .NET](https://dotnet.microsoft.com/en-us/platform/support/policy/dotnet-core), consultada em 30/11/2026: .NET 9 encerrado em 10/11/2026 e .NET 10 LTS até 14/11/2028.
- [Migração ASP.NET Core 9 → 10](https://learn.microsoft.com/en-us/aspnet/core/migration/90-to-100?view=aspnetcore-10.0), [breaking changes EF Core 10](https://learn.microsoft.com/en-us/ef/core/what-is-new/ef-core-10.0/breaking-changes) e [provider Npgsql 10](https://www.npgsql.org/efcore/release-notes/10.0.html): referência de compatibilidade, não evidência de migração já executada.
- [Segurança de GitHub Actions](https://docs.github.com/en/actions/reference/security/secure-use): permissões mínimas e fixação por SHA.
- [Configuração Git da Vercel](https://vercel.com/docs/project-configuration/git-configuration): efeito da opção de deploy por Git.
- [Arquitetura existente](../../ARCHITECTURE.md), [segurança](../../SECURITY.md), [operação PostgreSQL](../postgresql-operacao.md), [guia local](../portfolio-release-1.0.md), [PagBank](../pagbank.md), [dados pessoais](../personal-data-protection.md), [tracker Owner](../OWNER-INTEGRATION-TRACKER.md).
