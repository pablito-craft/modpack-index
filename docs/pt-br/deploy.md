# Deploy

1. Crie um projeto Pages e defina as variáveis do repositório `PAGES_PROJECT` e `PAGES_URL` (URL do site) e os secrets `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID`.
2. Crie o namespace KV (`wrangler kv namespace create ADMINS`) e preencha `worker/wrangler.toml`: `id`, `OWNER_EMAIL`, `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` e as rotas `<domínio>/hook` e `<domínio>/api/*`.
3. Defina os secrets do Worker: `wrangler secret put WEBHOOK_SECRET` e `wrangler secret put GITHUB_TOKEN` (token fine-grained só para este repositório, com Contents e Actions de escrita e Metadata de leitura).
4. Publique o Worker: `cd worker && wrangler deploy`.
5. No Zero Trust do Cloudflare crie uma aplicação Access self-hosted para `<domínio>/admin*` e `<domínio>/api/*` (PIN por e-mail e GitHub; política que permite qualquer usuário autenticado, pois a autorização é feita pelo Worker). Não proteja `/hook`.
6. Crie um webhook da organização para o evento push apontando para `https://<domínio>/hook`, conteúdo JSON, com o mesmo secret.
7. Execute o workflow de build manualmente e confira `index.json` e `/admin`.
