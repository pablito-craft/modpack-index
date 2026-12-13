# Formato do índice

O índice é um conjunto de arquivos JSON estáticos publicados na raiz do site. Todo arquivo traz `schemaVersion: 1`. Os JSON Schemas ficam em `/schema/`.

| Arquivo | Conteúdo |
|---|---|
| `index.json` | `{ schemaVersion, generatedAt, packs[] }`, um resumo por pack (sem a lista de mods) |
| `packs/<id>.json` | Resumo mais `mods[]` |
| `icons/<id>-<hash>.png` | Ícone do pack; o hash muda quando a imagem muda |
| `categories.json` | Categorias e subcategorias válidas com nomes em `pt-BR`, `en-US` e `es` |

## Campos do pack

`id`, `name`, `description`, `icon`, `version`, `minecraft`, `loader { type, version }`, `category`, `subcategory`, `repo`, `packUrl` (`pack.toml` bruto, ponto de entrada de um instalador packwiz), `updatedAt`, `modCount`.

## Campos do mod

`file`, `name`, `version`, `slug`, `url`, `source` (`modrinth`, `curseforge` ou `other`), `side` (`both`, `client` ou `server`). Nome e versão vêm da API do Modrinth; mods de outras fontes mantêm o nome do arquivo packwiz e `version: null`.

## Origem dos dados

- `pack.toml`: nome, descrição, versão, versões do Minecraft e do loader.
- `birb-pack.toml` no repositório do pack: categoria e subcategoria.
- `index.toml` e `mods/*.pw.toml`: lista de mods.
- `icon.png` na raiz do repositório.
- Sem descrição no `pack.toml`, usa-se a descrição do repositório.
