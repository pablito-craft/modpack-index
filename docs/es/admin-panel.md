# Panel de administración

`/admin` está protegido por Cloudflare Access, que solo autentica al usuario. Después el Worker comprueba el correo en la lista de administradores guardada en KV.

- `owner`: gestiona packs y administradores. El correo de `OWNER_EMAIL` siempre es owner y no se puede quitar.
- `admin`: añade y quita packs, fuerza rebuilds y consulta los builds.

Cada cambio es un commit en `sources.json` con el trailer `Requested-by`, así que el historial de git sirve de auditoría. Las peticiones que modifican datos deben venir del mismo origen que el panel.
