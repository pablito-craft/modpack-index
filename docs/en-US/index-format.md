# Index format

The index is a set of static JSON files published at the site root. Every file carries `schemaVersion: 1`. JSON Schemas are published under `/schema/`.

| File | Content |
|---|---|
| `index.json` | `{ schemaVersion, generatedAt, packs[] }`, one summary per pack (no mod list) |
| `packs/<id>.json` | Summary plus `mods[]` |
| `icons/<id>-<hash>.png` | Pack icon, the hash changes when the image changes |
| `categories.json` | Valid categories and subcategories with names in `pt-BR`, `en-US` and `es` |

## Pack fields

`id`, `name`, `description`, `icon`, `version`, `minecraft`, `loader { type, version }`, `category`, `subcategory`, `repo`, `packUrl` (raw `pack.toml`, the entry point for a packwiz installer), `updatedAt`, `modCount`.

## Mod fields

`file`, `name`, `version`, `slug`, `url`, `source` (`modrinth`, `curseforge` or `other`), `side` (`both`, `client` or `server`). Name and version are resolved through the Modrinth API; mods from other sources keep the name from the packwiz file and `version: null`.

## Where the data comes from

- `pack.toml`: name, description, version, Minecraft and loader versions.
- `birb-pack.toml` in the pack repository: category and subcategory.
- `index.toml` and `mods/*.pw.toml`: the mod list.
- `icon.png` at the repository root.
- When `pack.toml` has no description the repository description is used.
