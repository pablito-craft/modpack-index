# Painel admin

O `/admin` é protegido pelo Cloudflare Access, que apenas autentica o usuário. O Worker então confere o e-mail na lista de administradores guardada no KV.

- `owner`: gerencia packs e administradores. O e-mail em `OWNER_EMAIL` é sempre owner e não pode ser removido.
- `admin`: adiciona e remove packs, força rebuilds e consulta os builds.

Toda alteração é um commit no `sources.json` com o trailer `Requested-by`, então o histórico do git é a auditoria. Requisições que alteram dados precisam vir da mesma origem do painel.
