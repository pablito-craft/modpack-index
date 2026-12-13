# Admin panel

`/admin` is protected by Cloudflare Access, which only authenticates the user. The Worker then checks the email against the admin list stored in KV.

- `owner`: manages packs and admins. The email configured in `OWNER_EMAIL` is always an owner and cannot be removed.
- `admin`: adds and removes packs, forces rebuilds and reads builds.

Every change is a commit to `sources.json` with a `Requested-by` trailer, so git history is the audit log. Requests that change data must come from the same origin as the panel.
