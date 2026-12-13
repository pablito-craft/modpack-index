# Despliegue

1. Crea un proyecto de Pages y define las variables del repositorio `PAGES_PROJECT` y `PAGES_URL` (URL del sitio) y los secrets `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`.
2. Crea el namespace KV (`wrangler kv namespace create ADMINS`) y rellena `worker/wrangler.toml`: `id`, `OWNER_EMAIL`, `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` y las rutas `<dominio>/hook` y `<dominio>/api/*`.
3. Define los secrets del Worker: `wrangler secret put WEBHOOK_SECRET` y `wrangler secret put GITHUB_TOKEN` (token fine-grained solo para este repositorio, con Contents y Actions de escritura y Metadata de lectura).
4. Despliega el Worker: `cd worker && wrangler deploy`.
5. En Zero Trust de Cloudflare crea una aplicación Access self-hosted para `<dominio>/admin*` y `<dominio>/api/*` (PIN por correo y GitHub; política que permite a cualquier usuario autenticado, porque la autorización la hace el Worker). No protejas `/hook`.
6. Crea un webhook de la organización para el evento push que apunte a `https://<dominio>/hook`, contenido JSON, con el mismo secret.
7. Ejecuta el workflow de build manualmente y comprueba `index.json` y `/admin`.
