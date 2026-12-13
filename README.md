# Modpack Index

Português (pt-BR) | English (en-US) | Español (es)

## Português (pt-BR)

Índice central de modpacks packwiz. Monitora os repositórios listados em `sources.json`, detecta versões novas e publica JSON estático com nome, descrição, ícone, versão, Minecraft, loader, categoria e lista de mods. Um painel admin permite adicionar e remover packs.

Documentação: [formato do índice](docs/pt-br/index-format.md), [adicionar um pack](docs/pt-br/adding-a-pack.md), [painel admin](docs/pt-br/admin-panel.md), [deploy](docs/pt-br/deploy.md).

## English (en-US)

Central index of packwiz modpacks. It watches the repositories listed in `sources.json`, detects new versions and publishes static JSON with name, description, icon, version, Minecraft, loader, category and mod list. An admin panel adds and removes packs.

Documentation: [index format](docs/en-US/index-format.md), [adding a pack](docs/en-US/adding-a-pack.md), [admin panel](docs/en-US/admin-panel.md), [deploy](docs/en-US/deploy.md).

## Español (es)

Índice central de modpacks packwiz. Vigila los repositorios de `sources.json`, detecta versiones nuevas y publica JSON estático con nombre, descripción, icono, versión, Minecraft, loader, categoría y lista de mods. Un panel de administración añade y quita packs.

Documentación: [formato del índice](docs/es/index-format.md), [añadir un pack](docs/es/adding-a-pack.md), [panel de administración](docs/es/admin-panel.md), [despliegue](docs/es/deploy.md).

## Development

```
npm ci
npm test
npm run build:cli && node dist-cli/cli.js --out dist
```

License: MIT.
