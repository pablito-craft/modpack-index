# Formato del índice

El índice es un conjunto de archivos JSON estáticos publicados en la raíz del sitio. Todos incluyen `schemaVersion: 1`. Los JSON Schemas están en `/schema/`.

| Archivo | Contenido |
|---|---|
| `index.json` | `{ schemaVersion, generatedAt, packs[] }`, un resumen por pack (sin la lista de mods) |
| `packs/<id>.json` | Resumen más `mods[]` |
| `icons/<id>-<hash>.png` | Icono del pack; el hash cambia cuando cambia la imagen |
| `categories.json` | Categorías y subcategorías válidas con nombres en `pt-BR`, `en-US` y `es` |

## Campos del pack

`id`, `name`, `description`, `icon`, `version`, `minecraft`, `loader { type, version }`, `category`, `subcategory`, `repo`, `packUrl` (`pack.toml` sin procesar, punto de entrada de un instalador packwiz), `updatedAt`, `modCount`.

## Campos del mod

`file`, `name`, `version`, `slug`, `url`, `source` (`modrinth`, `curseforge` u `other`), `side` (`both`, `client` o `server`). El nombre y la versión vienen de la API de Modrinth; los mods de otras fuentes conservan el nombre del archivo packwiz y `version: null`.

## Origen de los datos

- `pack.toml`: nombre, descripción, versión, versiones de Minecraft y del loader.
- `birb-pack.toml` en el repositorio del pack: categoría y subcategoría.
- `index.toml` y `mods/*.pw.toml`: lista de mods.
- `icon.png` en la raíz del repositorio.
- Si `pack.toml` no tiene descripción se usa la del repositorio.
