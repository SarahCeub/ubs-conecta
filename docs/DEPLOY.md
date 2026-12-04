# Deploy na Vercel — UBS Conecta

O site e a API são publicados juntos num único projeto da Vercel.

- **Endereço de produção:** <https://ubs-conecta-steel.vercel.app/>
- **Projeto na Vercel:** `ubs-conecta`
- Arquitetura geral: veja [ARQUITETURA.md](ARQUITETURA.md)

## Como funciona

| Peça | Arquivo | Papel |
|---|---|---|
| Configuração | `vercel.json` | Comandos de instalação e build, pasta de saída, função e rotas |
| Build | `scripts/vercel-build.sh` | Gera o banco de demonstração, compila a API e o site |
| Função | `api/index.js` | Encaminha `/api/*` para o NestJS compilado |
| Handler | `backend/src/serverless.ts` | Cria a aplicação Nest uma vez por instância e reaproveita entre requisições |
| Arquivos ignorados | `.vercelignore` | Não envia `node_modules`, builds, bancos locais e `.env` |

### Rotas (`vercel.json`)

- `/api/(.*)` → função `api/index.js` (NestJS)
- Qualquer outra rota que não seja arquivo → `index.html` (SPA)

### Build (`scripts/vercel-build.sh`)

1. `prisma generate`
2. `prisma migrate deploy` num banco novo `backend/prisma/demo.db`
3. Seed com os dados de demonstração (`prisma/seed.ts`)
4. `nest build` da API
5. `vite build` do site, com `VITE_API_URL=/api/v1`

### Banco em produção

A função serverless é somente leitura. Na primeira requisição de cada instância, `serverless.ts` copia `demo.db` para `/tmp/ubs-conecta-demo.db` e aponta `DATABASE_URL` para lá.

**Consequência:** cadastros, agendamentos e anotações feitos no site somem quando a instância reinicia, e os dados voltam ao estado do seed. Serve para demonstração; para uso real, troque por um PostgreSQL gerenciado.

## Variáveis de ambiente (Production)

Configuradas no projeto da Vercel, com valores aleatórios que não estão no código:

| Variável | Uso |
|---|---|
| `JWT_ACCESS_SECRET` | Assinatura do access token |
| `JWT_REFRESH_SECRET` | Assinatura do refresh token |
| `DATA_ENCRYPTION_KEY` | Chave AES-256-GCM dos dados sensíveis |
| `DATA_HASH_KEY` | Chave HMAC para busca por CPF/CNS |

As mesmas chaves são usadas no build (seed) e em tempo de execução. Se forem trocadas, é preciso publicar de novo para regenerar o banco de demonstração.

## Publicar uma nova versão

Pré-requisitos: [Vercel CLI](https://vercel.com/docs/cli) instalada e login feito (`vercel login`).

Na raiz do projeto:

```powershell
vercel deploy --prod
```

Na primeira vez num computador novo, rode antes `vercel link` e escolha o projeto `ubs-conecta`.

> O projeto da Vercel ainda não está ligado ao repositório do GitHub. Ligando em *Project Settings → Git*, cada `git push` na branch `main` passa a publicar automaticamente.

## Verificar depois de publicar

- Saúde da API: <https://ubs-conecta-steel.vercel.app/api/v1/health/ready> deve responder `"database":"connected"`.
- Swagger: <https://ubs-conecta-steel.vercel.app/api/docs>
- Tela de login com os botões de **Acessos Rápidos de Demonstração**.
