# Deploy

1. Create a Pages project and set the repository variables `PAGES_PROJECT` and `PAGES_URL` (site URL) and the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
2. Create the KV namespace (`wrangler kv namespace create ADMINS`) and fill `worker/wrangler.toml`: `id`, `OWNER_EMAIL`, `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, and the routes for `<domain>/hook` and `<domain>/api/*`.
3. Set the Worker secrets: `wrangler secret put WEBHOOK_SECRET` and `wrangler secret put GITHUB_TOKEN` (fine-grained token for this repository with Contents and Actions write, Metadata read).
4. Deploy the Worker: `cd worker && wrangler deploy`.
5. In Cloudflare Zero Trust create a self-hosted Access application for `<domain>/admin*` and `<domain>/api/*` (one-time PIN and GitHub, policy allowing any authenticated user; authorization is done by the Worker). Do not protect `/hook`.
6. Create an organization webhook for the push event pointing to `https://<domain>/hook`, JSON content type, with the same secret.
7. Run the build workflow manually and check `index.json` and `/admin`.
