# Quality gates e supply chain — Pacote 03

Atualização posterior, PR #25: este documento preserva as medições iniciais do pacote. A [consolidação corretiva](CHECKOUT-STORAGE-PRIVACY.md) registra o checkout e as validações atuais; a [revisão CodeQL](CODEQL-CSRF-REVIEW.md) substitui a estratégia inicial pela análise completa em PR/main, descreve os seis achados contextuais e a limitação local de recursos. Não use a aprovação de uma análise do diff como prova de análise integral.

Referência de implementação: 30/11/2026, branch `ci/quality-and-supply-chain`, baseada em `17744141821cc3861db3c86f6d13fde1683832de` (Pacote 02 integrado pela PR #19). A [baseline](BASELINE.md) e o [gate de runtime/PostgreSQL](RUNTIME-POSTGRES-GATE.md) permanecem registros históricos intactos.

## Resultado e limites

E03, E04, E06, E07 e E10 têm implementação e validação local descritas abaixo. A execução dos novos jobs no GitHub, a análise CodeQL real e a proteção da main ainda dependem da abertura manual da PR e das configurações do repositório. Não se atribui aprovação remota a estes workflows antes dessa execução.

Nenhum backend, contrato financeiro, autenticação, criptografia, migration, CSS, layout ou asset foi alterado. As correções React se limitam a dependências de hooks, tratamento já existente de armazenamento e separação de exports puros para Fast Refresh. A requisição de cotação conserva o mesmo JSON. O adaptador Google conserva o envelope `Arguments` [documentado pelo provedor](https://developers.google.com/tag-platform/gtagjs), protegido por asserção; somente essa instrução tem exceção justificada de `prefer-rest-params`. Não há exceção geral de regras TypeScript/hooks, `any` novo ou `ts-ignore`.

O trabalho usa worktree isolado. Arquivos locais preexistentes e evidências descartáveis não fazem parte dos commits. Não houve acesso autenticado, pedidos, pagamentos ou escrita no ambiente publicado, alteração cloud, deploy, release, merge ou criação automática de PR.

## Workflows antes e depois

| Workflow | Antes do pacote | Agora |
|---|---|---|
| Official storefront | Push main e branches de trabalho mais PR; tipos apenas vitrine; contratos/Node/builds | Push main e PR main; `Web quality` com lint/tipos dos dois apps, coverage e políticas, build único e legado; `Browser and accessibility` reutiliza esse pacote |
| Backend CI | SQLite e PostgreSQL 18 obrigatório; reutilizável; filtros de caminhos | Preserva ambos e `workflow_call`; acrescenta coverage medido, retenção, timeout e concurrency; executa em toda PR main |
| Backend production deploy (manual only) | Confirmação explícita, main, Production, OIDC no deploy | Mesmas restrições; SHAs, timeout e fila sem cancelamento da implantação |
| Security | Não existia | Histórico Gitleaks, publicação, npm em três escopos, NuGet transitivo; dependency review nas PRs; auditoria semanal na main |
| CodeQL | Não existia como workflow versionado | Matriz JavaScript/TypeScript e C#, queries `security-extended`, análise sem build, gate SARIF e publicação de resultados |
| Workflow policy | Não existia | Actionlint e política de SHAs/permissões, inclusive quando a contribuição modifica o deploy manual |

Push de branch de trabalho sem PR não dispara o conjunto completo. Abrir/atualizar PR para main o dispara uma vez; o merge mantém a validação de main. Todos os workflows de PR executam sem filtro de caminhos, para não deixar checks obrigatórios eternamente pendentes. A contrapartida é executar backend mesmo em PR documental. Atualizações obsoletas da mesma PR/ref são canceladas. A execução manual de produção e seu backend reutilizável não são cancelados automaticamente.

Não há cache de `node_modules` nem de pacote compilado entre commits. O cache npm existente usa os lockfiles e as instalações continuam `npm ci`. O pacote web passa apenas entre jobs do mesmo run. Não foi adicionado cache NuGet sem lockfile. O backend continua fazendo build independente em SQLite e PostgreSQL, conforme isolamento do Pacote 02.

Timeouts de jobs: web 20 min, browser 25 min, cada backend 20 min, scanners 15 min, dependency review 5 min, cada CodeQL 25 min, workflow policy 5 min, deploy 15 min. Retries Playwright: **zero**. Os limites individuais preexistentes dos cenários não foram aumentados.

Artefatos: relatórios web, coverage, SQLite, PostgreSQL, scanners, CodeQL, traces e screenshots de falha por **7 dias**; pacote web e `.net-app` por **1 dia**. Uploads de diagnóstico usam `always()` e falham se nenhum arquivo for encontrado. Falha anterior à produção de relatórios continua sendo falha de job, nunca um scan limpo.

## Suítes e reprodução

Pré-requisitos: Node 24, SDK definido em `global.json`, Python 3; para provas locais, Gitleaks 8.30.1 e Chrome. No runner, Playwright instala seu Chromium e dependências Linux com `playwright install --with-deps chromium`. Ferramentas Linux vêm de releases oficiais com SHA-256 verificado em `scripts/quality/install-tools.sh`: actionlint 1.7.12 e Gitleaks 8.30.1. Erro de download, checksum ou scanner falha o job.

```powershell
npm ci
npm ci --prefix frontend
npm ci --prefix owner-ui
npm run lint
npm run typecheck
npm run test:coverage
npm --prefix frontend run test:coverage
npm --prefix owner-ui run test:coverage
python scripts/quality/coverage.py web --check --output test-results/quality/web-coverage.json
npm run test:policies
python tests/coverage-policy.test.py
npm run build:quality
$env:BURGER_BUILD_OUTPUT_DIR = (Get-Content test-results/quality/package-path.txt -Raw).Trim()
npm run test:legacy
npm run test:browser:quality
npm run test:gates:negative
npm run audit:dependencies
dotnet restore backend/BurgerHouse.sln
npm run audit:nuget
dotnet test backend/BurgerHouse.sln -c Release --filter "FullyQualifiedName!~ExternalSandboxCheckoutTests" --collect:"XPlat Code Coverage" --logger trx --results-directory test-results/quality/backend
python scripts/quality/coverage.py backend test-results/quality/backend --check
actionlint
node scripts/quality/check-workflows.mjs
python scripts/check-publication.py --history
gitleaks git --log-opts="--all" --redact=100 --config .gitleaks.toml
git diff --check
```

Em Bash, após o build: `export BURGER_BUILD_OUTPUT_DIR="$(cat test-results/quality/package-path.txt)"`. O CI recebe esse caminho por `GITHUB_ENV`. Remover a variável permite que `npm run test:legacy` construa e remova seu próprio pacote novo; o mesmo helper já atende o setup Playwright. Não é necessário publicar preview. PostgreSQL usa `scripts/test-postgres.ps1` e o laboratório descrito no documento do Pacote 02, com `TBH_REQUIRE_POSTGRES=1`; ausência do banco nunca permite fallback SQLite nesse gate.

Vitest: `vitest.config.ts` selecionado explicitamente em `test`, `test:watch` e coverage; `vitest.legacy.config.ts` no legado e recorte administrativo. Os outros arquivos de configuração, com responsabilidades históricas distintas, continuam preservados. As suites antigas `*.e2e.js` não são adicionadas ao gate: cenários anteriores de identidade/SSR têm equivalentes atuais na integração. Browser CI usa exclusivamente `playwright.integration.config.ts` e `playwright.owner.config.js`.

O renderer legado lê `static/index.html` do pacote oficial. `/` e `/menu` usam a mesma entrada SPA; rota desconhecida falha. Os dois testes de hero preservados verificam first paint do título/poster, asset existente e entrada de módulo sem scripts inline. Nonces SSR e a campanha antiga de três burgers foram substituídos por essas propriedades atuais: navegação, cardápio, fotos e hero sem JavaScript têm cobertura equivalente em `frontend-audit.spec.ts` e `menu-images.spec.ts`. Privacidade agora valida a página realmente empacotada, incluindo dados, CPF, telefone, e-mail, PagBank, retenção, direitos, eliminação e contato. Módulos de raiz com consumidores continuam mantidos.

### Navegador e isolamento

Integração cobre checkout, validação de catálogo, preços, cotação, retorno de pagamento simulado, persistência, privacidade, consentimento, imagens, teclado, responsividade e hero sem JavaScript. Owner cobre contratos administrativos, autenticação simulada, finanças, KPI, entrypoints e matriz estrutural de telas/overlays. Axe existente cobre checkout, documentos/consentimento e o recorte de KPIs do Owner (WCAG A/AA pertinentes); isso não certifica toda a interface ou acessibilidade manual.

Servidores locais têm portas efêmeras, pacote novo e nenhum upstream de API real. Fixtures interceptam APIs; limite de origem bloqueia tráfego externo. Serviços reais e testes externos continuam opt-in (`TBH_EXTERNAL_SANDBOX`, suíte browser/SQLite específica, browsers adicionais); não são contados como aprovados pelo gate padrão.

`test-browser.mjs` cria diretório novo por run e valida processo e JSON. Exige no mínimo 59 passes desktop e 41 mobile, 105 Owner, presença dos arquivos críticos e ausência de falhas, flakes ou erros globais. Skip precisa ter anotação com justificativa. Coleta vazia ou parcial abaixo desses mínimos reprova. A suíte atual do Owner tem mais um teste de regressão, sem substituir os 104 anteriores.

A baseline registrou timeout inicial mobile em `local sandbox keeps store tab`. A navegação de `review` agora espera `domcontentloaded` e o botão hidratado que representa prontidão real, sem depender do carregamento de mídia decorativa. A falha original não reapareceu; não se afirma causa de produção comprovada. Nesta intervenção, a primeira suíte Owner teve dois timeouts em `page.evaluate` do helper de layout aguardando `animation.finished`. O trace localizou essa espera; animações pausadas podem nunca terminá-la. A medição agora finaliza animações de duração finita, conservando as asserções de geometria e comportamento. Um teste com animação finita pausada protege a correção. Não foram adicionados retries nem aumentados timeouts.

## Coverage efetivamente medido

| Escopo | Suíte | Resultado medido | Limite de interpretação |
|---|---|---|---|
| Contratos compartilhados | Vitest 42 testes | statements 79,57%; branches 72,18%; functions 71,92%; lines 82,81% | `shared/storefront/**/*.ts`, exceto tipos sem execução e testes; não é cobertura React completa |
| Vitrine | Node 30 testes | lines 99,09%; branches 82,04%; functions 88,89% | Somente módulos `.ts` carregados por esses testes: storage, consentimento, analytics, utilitários, ingredientes/nutrição |
| Owner | Node 72 testes | lines 89,39%; branches 86,13%; functions 76,62% | Serviços carregados; não inclui todos os componentes, hooks ou telas |
| Backend | 751 testes SQLite | 6.488/7.721 linhas (84,03%) em 106 arquivos medidos | União das linhas dos quatro relatórios Cobertura de Domain/Application/Infrastructure/Api; exclui migrations, snapshots e ferramentas; não é coverage PostgreSQL |

Frontend nativo usa coverage experimental do Node 24 e exporta LCOV; contratos usam V8/Vitest 4.1.12; backend usa o coletor coverlet já existente. O agregador une hits por arquivo/linha, inclusive cópias anexadas em TRX, sem somar denominadores duplicados. LCOV, Cobertura e resumos JSON ficam nos artefatos. Ausência de módulo exigido, relatório ausente ou nenhuma linha relevante reprova.

Pisos por arquivo, definidos abaixo da medição atual e proporcionais ao risco, em `scripts/quality/coverage-policy.json`:

| Arquivo/módulo crítico | Linhas medidas | Piso |
|---|---:|---:|
| shared checkout/validation | 79,55% | 75% |
| shared api-client | 100% | 95% |
| vitrine cartStorage | 93,98% | 90% |
| vitrine consent | 100% | 95% |
| Owner adminHttp | 90,82% | 85% |
| Owner ownerFinance | 98,61% | 95% |
| Domain Payment | 73,03% | 70% |
| Domain Order | 88,44% | 85% |
| ProcessPaymentWebhookHandler | 92,40% | 90% |
| AesGcmPersonalDataProtector | 100% | 95% |
| AdminIdentity | 96,67% | 95% |
| AdminAuthController | 100% | 95% |
| PagBankWebhooksController | 74,03% | 70% |

Não há piso global arbitrário. A cobertura de Payment/webhooks ainda comporta evolução futura; estes pisos impedem regressão abaixo do orçamento medido, sem declarar testes inexistentes.

## Política de segurança

- Gitleaks: qualquer achado bloqueia; histórico acessível completo (`fetch-depth: 0`, `--all`), configuração existente e redaction 100%. Falha operacional também bloqueia.
- npm: três lockfiles, incluindo dependências de desenvolvimento; metadados e vulnerabilidades JSON são validados. High/critical bloqueiam. Low/moderate ficam no relatório; não se aplica `audit fix`.
- NuGet: solução inteira, dependências diretas e transitivas; high/critical bloqueiam. Erro de processo, JSON inválido, projetos ausentes ou erro reportado pelo scanner bloqueiam. Não é análise do SO/runtime.
- CodeQL: JavaScript/TypeScript e C#, `security-extended`, modo sem build. SARIF com `security-severity >= 7` bloqueia. Resultado de segurança sem severidade reconhecida, relatório ausente ou execução malsucedida bloqueia. Resultados são publicados mesmo quando o piso reprova, preservando diagnóstico.
- Dependency review: PRs para main; dependência introduzida high/critical reprova, sem comentário automático nem token de escrita na PR. Complementa o audit do conjunto instalado, identificando a mudança.
- Política de publicação existente permanece obrigatória, inclusive história. Não substitui revisão humana de imagens ou direitos.

Não existem exceções de vulnerabilidade neste pacote. Uma futura exceção exigiria justificativa de aplicabilidade, responsável e vencimento explícitos; não há allowlist genérica de advisories nem erro convertido em relatório limpo.

### Permissões, pins e manutenção

Todos os workflows declaram `contents: read`. Única permissão OIDC `id-token: write`: job `deploy` manual, restrito à main, confirmação `true` e ambiente `Production`. Somente os jobs de análise CodeQL recebem `security-events: write` para publicação de resultados; não há `contents: write`, `pull-requests: write` ou `pull_request_target`. Fork PRs usam o contexto padrão de leitura e nenhum segredo de produção. A permissão de publicação CodeQL segue o tratamento especial de PRs do próprio GitHub.

SHAs completos conferidos via refs/tags dos repositórios oficiais em 30/11/2026; comentários de versão são conservados em cada `uses`:

| Action | Versão de referência | Commit |
|---|---|---|
| actions/checkout | v4 | `11d5960a326750d5838078e36cf38b85af677262` |
| actions/setup-node | v4 | `49933ea5288caeca8642d1e84afbd3f7d6820020` |
| actions/setup-dotnet | v4 | `67a3573c9a986a3f9c594539f4ab511d57bb3ce9` |
| actions/upload-artifact | v4 | `ea165f8d65b6e75b540449e92b4886f43607fa02` |
| actions/download-artifact | v4 | `d3f86a106a0bac45b974a628896c90dbdf5c8093` |
| Azure/login | v2 | `7184910d9eb2b1c5e48f7073824a90609bb9b6d6` |
| Azure/webapps-deploy | v3 | `02a81bead70021f5284939794bcec79c271ab383` |
| github/codeql-action | v4 | `915412ff23e8b7659517e607487dbeae018f2934` |
| actions/dependency-review-action | v5.0.1 | `bbc44d14a204704ccc493733616cd1e93a0321ec` |

Não se alteraram majors das Actions existentes. As novas Actions usam releases oficiais compatíveis. O checker versionado reprova tag mutável, escalada de escrita e OIDC fora do deploy; actionlint valida sintaxe, expressões e contexto dos seis workflows.

Dependabot semanal: um bloco npm com os três diretórios (limite 3 PRs, minor/patch agrupados por produção/desenvolvimento), NuGet `/backend` (limite 2, servicing agrupado, major ignorado para preservar a migração LTS deliberada) e GitHub Actions (limite 2, agrupadas). Sem entradas duplicadas ou auto merge. As versões Linux dos dois CLIs têm checksum fixo e atualização manual revisada; não são atualizadas por Dependabot.

CodeQL e dependency review são elegíveis gratuitamente em repositório público, conforme [CodeQL](https://docs.github.com/en/code-security/code-scanning/introduction-to-code-scanning/about-code-scanning-with-codeql) e [dependency review](https://docs.github.com/en/code-security/supply-chain-security/understanding-your-software-supply-chain/about-dependency-review). A visibilidade pública foi confirmada. Nenhum serviço/plano pago foi habilitado ou contratado. Não se verificou faturamento da conta; o uso de runners/artefatos continua sujeito às regras e limites do GitHub. Retenção curta e cancelamento controlam consumo.

## Validação e evidências

Resultados locais conclusivos, sem somar execuções sobrepostas como testes únicos:

- ESLint: zero erros/avisos nas duas aplicações e contratos; typecheck dos dois apps aprovado.
- Legado: 18 arquivos, 173 testes aprovados; mensagens conhecidas de navegação não implementada do JSDOM continuam visíveis.
- Contratos Vitest 42/42; Node vitrine 30/30; Node Owner 72/72, todos com coverage; orçamento por módulo aprovado.
- Playwright/axe: integração 100 aprovados (59 desktop, 41 mobile), 18 skips intencionais anotados; Owner 105/105, sem skips, retries ou flakes. O cenário mobile da baseline também passou em três repetições independentes (`--repeat-each=3`, perfis/servidores novos), em aproximadamente 2 s por caso, sem retries.
- Builds Release oficiais da vitrine e Owner, empacotamento estático e verificação de rotas/headers/assets aprovados. Avisos existentes de chunks de mapa acima de 500 kB permanecem visíveis.
- Políticas estáticas e ferramentas: 15/15 testes Node; agregação/pisos de coverage: 3/3 testes Python.
- Backend com coleta de coverage: 751/751 (Domain 142, Application 49, Infrastructure 318, Api 242). PostgreSQL 18: reutilizada evidência válida 170/170 do Pacote 02 e execução remota aprovada da PR #19; nenhum código backend, filtro, provider ou script PostgreSQL foi alterado neste pacote. A nova execução remota permanece pendente.
- npm audit nos três escopos e NuGet nos oito projetos, com transitivas: nenhum advisory reportado nesta data. Consultas de advisories precisam continuar recorrentes.
- Gitleaks com redaction, política de publicação histórica, actionlint, política de permissões e `git diff --check`: aprovados antes do push.

Provas negativas reproduzíveis: `npm run test:gates:negative` gera arquivos ignorados em diretório único, sem mudar o código da aplicação. ESLint rejeita hook condicional; TypeScript rejeita atribuição incompatível; Gitleaks rejeita material aleatório não funcional, mantém relatório redigido e remove o arquivo sintético; Playwright executa dois casos deliberadamente inválidos (contrato e imagem sem alt), retorna 1, e o validador rejeita o relatório. Nenhum desses dois casos integra os resultados positivos. Os testes de política também rejeitam high/critical npm, advisory NuGet transitivo, erro de scanner, SARIF alto/execução falha, zero coleta browser, piso ausente/insuficiente, SHA mutável e OIDC indevido. Nenhum segredo real ou dependência vulnerável foi versionado para esse ensaio.

Relatórios brutos ficam ignorados localmente em `test-results/quality` ou no diretório descartável da intervenção; somente esta síntese técnica é versionada. No CI, cada workflow publica os artefatos descritos acima.

O ensaio backend local excluiu explicitamente a classe `ExternalSandboxCheckoutTests`, que não entra nos 751 aprovados. No workflow SQLite, o mesmo teste permanece coletável, mas seu atributo marca skip com justificativa quando falta opt-in/credencial sintética; `TBH_EXTERNAL_SANDBOX=0` é explícito. PostgreSQL seleciona apenas as classes do gate, mantendo esse cenário externo fora do recorte.

## Proteção da main e pendências externas

Após a execução real da PR, o mantenedor deve selecionar os contextos exatos exibidos pelo GitHub:

| Workflow | Check/job recomendado como obrigatório |
|---|---|
| Official storefront | `Web quality`; `Browser and accessibility` |
| Backend CI | `build`; `PostgreSQL 18 integration (required)` |
| Security | `Secret and dependency gates`; `Dependency review` |
| Workflow policy | `Workflow syntax and permissions` |
| CodeQL | `CodeQL (javascript-typescript)`; `CodeQL (csharp)` |

Usar o contexto da execução direta do Backend CI; a chamada reutilizável do deploy pode exibir prefixo adicional. A proteção não deve exigir o job `deploy`, que permanece exclusivamente manual. Não foram editados rulesets, branch protection ou configurações privadas.

Pendências: abrir a PR manualmente, comprovar todos os novos jobs no runner, confirmar geração/upload CodeQL e dependency review, então configurar checks obrigatórios. Se CodeQL default setup já estiver ativo, o mantenedor deve substituí-lo pelo advanced setup deste workflow para evitar duplicação; essa configuração privada não foi consultada/alterada. Dependency graph/code scanning devem estar disponíveis conforme a configuração do repositório. Eventual impedimento externo deve permanecer falha explícita, sem `continue-on-error`.

Estas pendências não autorizam deploy nem homologação comercial, não alteram R01–R06 da baseline e não impedem revisão do código e das evidências locais deste pacote.
