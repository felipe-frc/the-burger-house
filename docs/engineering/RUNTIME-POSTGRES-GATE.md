# Runtime suportado e gate PostgreSQL — Pacote 02

Implementação de E01/E02 da [baseline histórica de 30/11/2026](BASELINE.md). A baseline permanece inalterada. Este documento descreve o código migrado; não comprova atualização do ambiente Azure publicado.

## Versões e escopo

| Item | Antes | Agora |
|---|---|---|
| SDK de validação | 9.0.315, sem pin | 10.0.404, `global.json` |
| TFM dos 11 projetos, incluindo ferramentas | net9.0 | net10.0 |
| ASP.NET Core local / imagens de runtime | 9.0.17 local / imagem 9.0 | 10.0.15 |
| OpenAPI / Mvc.Testing | 9.0.17 | 10.0.15 |
| EF Core SQLite / Design / dotnet-ef | 9.0.19 | 10.0.15 |
| Npgsql EF provider | 9.0.4 | 10.0.4 |
| Docker SDK / ASP.NET | 9.0 / 9.0 | 10.0.404 / 10.0.15 |
| PostgreSQL | Laboratório opcional | Laboratório opcional no teste padrão; PostgreSQL 18 obrigatório no novo job |

Versões estáveis consultadas nas fontes oficiais Microsoft/NuGet em 30/11/2026. `global.json` impede previews e mudança automática de feature band; `latestPatch` permite um SDK de servicing mais recente no mesmo band. O CI instala a versão declarada no arquivo; o Dockerfile copia esse pin e usa imagens oficiais com versões explícitas.

SkiaSharp, xUnit, Test SDK, coverlet e dependências frontend foram preservados. As APIs obsoletas `KnownNetworks`/`Microsoft.AspNetCore.HttpOverrides.IPNetwork` foram adaptadas para `KnownIPNetworks`/`System.Net.IPNetwork`, mantendo as chaves de configuração existentes, as faixas confiáveis e a recusa de redes irrestritas. O novo construtor usa a base canônica `127.0.0.0/8`, preservando a mesma rede de loopback.

Nenhum contrato HTTP, regra financeira, mecanismo de autenticação/criptografia, componente Owner ou arquivo de migration foi alterado. Os ajustes de provider e novas asserções pertencem exclusivamente às suítes de teste.

## SDK e execução local

Instale o SDK estável indicado em `global.json`. Uma instalação privada opcional, na raiz do clone, usa o mecanismo oficial sem alterar o PATH global:

```powershell
New-Item -ItemType Directory -Path .test-tmp -Force | Out-Null
Invoke-WebRequest https://dot.net/v1/dotnet-install.ps1 -OutFile .test-tmp/dotnet-install.ps1
& ./.test-tmp/dotnet-install.ps1 -Version 10.0.404 -InstallDir .test-tmp/dotnet10 -NoPath
$env:DOTNET_ROOT = (Resolve-Path .test-tmp/dotnet10).Path
$env:PATH = $env:DOTNET_ROOT + ';' + $env:PATH
dotnet --version
dotnet restore backend/BurgerHouse.sln
dotnet build backend/BurgerHouse.sln --configuration Release --no-restore
dotnet tool restore --tool-manifest backend/.config/dotnet-tools.json
```

No Linux/macOS use a distribuição oficial apropriada ou `dotnet-install.sh` com a mesma versão. Não instale o runtime como substituto do SDK necessário para compilar. A resolução do SDK parte da pasta atual; execute os comandos dentro deste clone.

Para a suíte padrão SQLite, mantenha `TBH_POSTGRES_FLOW` ausente e `TBH_REQUIRE_POSTGRES` ausente ou `0`. `TBH_EXTERNAL_SANDBOX=0` mantém o teste externo desabilitado. A validação local deste pacote excluiu explicitamente esse teste, sem contá-lo como aprovado:

```powershell
$env:TBH_POSTGRES_FLOW = $null
$env:TBH_REQUIRE_POSTGRES = '0'
$env:TBH_EXTERNAL_SANDBOX = '0'
dotnet test backend/BurgerHouse.sln --configuration Release --no-build --no-restore `
  --filter 'FullyQualifiedName!~ExternalSandboxCheckoutTests' `
  --logger trx --results-directory test-results/backend-sqlite
```

### PostgreSQL local obrigatório

Use uma instância PostgreSQL 18 **descartável**, exclusiva do ensaio, ouvindo apenas em `127.0.0.1`. Crie nela o banco `tbh_migration_lab` e um usuário de teste com permissão para criar schemas. Nunca forneça conexão de produção, credenciais reais ou o banco persistente `tbh_portfolio_dev` ao runner.

Exemplo de conexão exclusivamente sintética, equivalente ao contrato do serviço de CI:

```powershell
$env:TBH_POSTGRES_FLOW = 'Host=127.0.0.1;Port=5432;Database=tbh_migration_lab;Username=tbh_ci;Password=tbh_ci_only;Timeout=5;Command Timeout=30;SSL Mode=Disable'
pwsh -File scripts/test-postgres.ps1 -NoBuild
```

Ajuste a porta para a instância descartável preparada. `SSL Mode=Disable` é específico desse laboratório loopback; a validação de TLS `VerifyFull` da aplicação em produção foi preservada.

O runner requer PowerShell 7, restore prévio e, com `-NoBuild`, build da mesma configuração (Release por padrão). Aceita `-Configuration`, `-ResultsDirectory` e `-ArtifactsPath` quando a compilação usa saídas customizadas. Sem `-NoBuild`, compila os testes, mas continua exigindo restore prévio.

O runner força `TBH_REQUIRE_POSTGRES=1` e desabilita a suíte externa PagBank durante a execução. Cada chamada cria uma pasta nova de resultados e restaura esses flags ao final. Falta de conexão, falha do processo de testes, falha/skip nos relatórios ou classe obrigatória não coletada encerram o gate com erro. Nenhum relatório anterior é reutilizado para aprovar uma execução.

`PostgresLab.cs` mantém o modo opcional do teste padrão, mas no modo obrigatório recusa configuração ausente e provider SQLite. A conexão deve usar host `127.0.0.1` e banco `tbh_migration_lab`; cada caso recebe schema `flow_<GUID>` e pooling desabilitado. Falha ao abrir PostgreSQL é propagada, sem tratamento que retorne SQLite. As migrations existentes são aplicadas apenas nesses schemas descartáveis.

Recorte: `AdminAgendaServiceTests`, `OrderPricingTests`, `OwnerTeamAndTrackingTests`, `ProductBatchTests`, `PagBankPaymentReconciliationServiceTests`, `PrivacyModuleTests`, `StorefrontFlowTests`, `AdminSecurityTests` e os novos `PostgresLabGuardTests`. São as oito classes da baseline mais oito casos unitários do guard. Os casos do guard incluem uma instância SQLite proposital para provar sua rejeição; os cenários de integração selecionam Npgsql real. O caso de privacidade desabilitada, antes explicitamente SQLite, também passou a respeitar o provider do laboratório.

Os relatórios incluem os projetos Domain/Application com zero casos do filtro; eles não aprovam o gate por si só. O runner exige coleta de todas as nove classes e testes aprovados. Não se trata de executar todos os testes da solução em PostgreSQL.

## CI e deploy manual

`backend-deploy.yml` permanece em push de main, PR para main e `workflow_call`. Os filtros agora também abrangem `global.json`, Dockerfile, runner PostgreSQL e workflow manual de backend.

- `build`: restore/build .NET 10, suíte SQLite existente, TRX e artefato publicado. Limpa os flags de PostgreSQL e desabilita a suíte externa; ela aparece como skip opt-in no CI padrão.
- `postgres`: serviço `postgres:18`, credenciais fixas exclusivamente sintéticas, banco de laboratório, conexão por loopback, health check `pg_isready`, restore/build e execução do runner obrigatório. Não possui condição de skip ou `continue-on-error`.
- Relatórios são enviados com `if: always()` como `backend-sqlite-results` e `backend-postgres-results`. O artefato `.net-app` mantém o nome consumido pelo workflow manual.

O job `build` do workflow manual **chama o workflow reutilizável completo**. Seu resultado só é bem-sucedido quando ambos os jobs internos passam. O deploy mantém `needs: build`, confirmação explícita, restrição à main, ambiente Production e OIDC exclusivo do job de deploy. Não há novo gatilho automático de implantação.

Os nomes dos checks de PR devem ser revisados pelo mantenedor caso existam rulesets externos com nomes fixos. Este pacote não altera rulesets ou configurações privadas do GitHub. Push da branch de trabalho não substitui a execução futura em PR/main; nenhum dispatch de deploy é necessário para validar o código localmente.

## Validação em 30/11/2026

| Verificação executada | Resultado | Comparação/condições |
|---|---|---|
| Restore/build Release da solução | Aprovados; zero warnings e erros | SDK 10.0.404, sem suprimir diagnósticos |
| HomologationFixture, RecoveryInspector e OwnerRecoveryHost | Três builds Release aprovados; zero warnings/erros | Todos os projetos auxiliares net10.0 |
| Backend SQLite final | 751/751: Domain 142, Application 49, Infrastructure 318, API 242 | Baseline: 743. Oito novos casos do guard; teste externo excluído explicitamente |
| Gate PostgreSQL real | 170/170: Infrastructure 82, API 88; todas as nove classes coletadas | Baseline: 162. PostgreSQL 18.1 local, SCRAM e credencial sintética; não equivale à suíte inteira em PostgreSQL |
| Prova negativa: configuração ausente | Falha esperada, exit 1; três casos ProductBatch recusados | `TBH_REQUIRE_POSTGRES=1`, conexão ausente; mensagem explícita de fallback SQLite desabilitado |
| Prova negativa: serviço indisponível | Falha esperada, exit 1; três casos ProductBatch recusados | Porta loopback livre, timeout de conexão de 1 s; exceção Npgsql, sem SQLite |
| Modelos EF SQLite e PostgreSQL | `has-pending-model-changes`: nenhuma alteração | dotnet-ef 10.0.15; nenhum arquivo de migration criado/modificado |
| Schema existente + artefato publicado | API .NET 10 iniciou em schema criado pelo artefato .NET 9 da baseline | Fixture antiga: 3/3. Startup: health 204, Owner anônimo 401 e catálogo 200; contagens de Products e histórico EF preservadas (1 e 4 no schema escolhido) |
| Auditoria NuGet transitiva | Nenhum pacote vulnerável reportado nos oito projetos da solução | Consulta após restore das dependências atualizadas; não é scanner do SO |
| Workflows | actionlint 1.7.12 sem erros; política de publicação 4/4 | Inclui asserções sobre serviço, gate sem skip, workflow reutilizável e dependência do deploy manual |
| Sintaxe e diff | Scripts PowerShell parseados; `git diff --check` aprovado | Sem alteração no frontend ou nas migrations |

A comparação não soma providers ou casos sobrepostos como testes únicos. O gate padrão foi validado usando o mesmo runner versionado do CI. As provas negativas são falhas deliberadas, registradas separadamente, e não foram contadas como aprovações dos cenários de integração.

Na preparação, uma chamada EF usou a opção abreviada de contexto em lugar de `--configuration Release`; a chamada correta concluiu sem mudanças de modelo. O ensaio composto inicial falhou por configuração CORS ausente no processo de teste após a preparação do host, sem fallback. A repetição do runner em processo novo, contendo somente o ambiente sintético de banco, aprovou os 170 casos sem mudar contratos ou suprimir testes. Os logs das tentativas foram preservados no diretório ignorado de validação.

As tags Docker oficiais foram verificadas no MCR (HTTP 200). Não há engine Docker instalada neste host: a imagem não foi construída/iniciada localmente. O artefato publicado foi iniciado diretamente com o runtime .NET 10 local. O job PostgreSQL Linux/GitHub será executado quando o workflow receber PR/main ou chamada reutilizável pertinente; validação local não é apresentada como run GitHub já aprovado.

E01 está implementado e validado no código da branch; a atualização do host/artefato Azure não foi executada. E02 está implementado no runner, testes e workflow, com prova local positiva e negativa; sua adoção em main/checks remotos depende da PR manual e revisão. Não houve deploy, mudança cloud, escrita em produção, pagamento externo ou contratação de serviço.

## Requisitos para futura implantação Azure

1. Disponibilizar no host o ASP.NET Core Runtime 10 com servicing suportado, ou construir e validar a imagem .NET 10 deste Dockerfile. Conferir a disponibilidade do stack Linux/Windows da instalação e a política de patches antes de publicar.
2. Publicar o artefato Release validado após autorização própria. Este pacote não executa deploy, muda o stack Azure ou atualiza o ambiente publicado.
3. Preservar conexão PostgreSQL/TLS, migrations, chave AES e key ring/Data Protection existentes. Não trocar chaves como efeito da atualização de framework. Não gerar/aplicar migration se o modelo não mudou.
4. Revalidar o schema existente, `/health/ready`, autenticação/CSRF, workers e contratos financeiros em homologação autorizada. O ensaio local deste pacote não constitui homologação financeira externa nem aceite do host Azure.
5. Manter as restrições do deploy manual e verificar que o novo job PostgreSQL foi aprovado antes da futura implantação.

Nenhum serviço foi contratado. SDK, actionlint e PostgreSQL usados na validação são locais. Os novos jobs podem consumir minutos/armazenamento da franquia GitHub Actions quando executados; este pacote não muda planos ou recursos cloud.

## Referências

- [SDK e runtime oficiais .NET 10](https://dotnet.microsoft.com/en-us/download/dotnet/10.0).
- [Migração ASP.NET Core 9 para 10](https://learn.microsoft.com/en-us/aspnet/core/migration/90-to-100?view=aspnetcore-10.0).
- [Mudança de KnownNetworks/IPNetwork no ASP.NET Core 10](https://learn.microsoft.com/pt-br/aspnet/core/breaking-changes/10/ipnetwork-knownnetworks-obsolete?view=aspnetcore-10.0).
- [Npgsql EF provider 10](https://www.npgsql.org/efcore/release-notes/10.0.html).
- [Operação PostgreSQL](../postgresql-operacao.md), [guia local](../portfolio-release-1.0.md), [baseline](BASELINE.md).
