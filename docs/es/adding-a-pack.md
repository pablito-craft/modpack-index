# Añadir y quitar un pack

## Requisitos

El repositorio del pack debe ser público, usar packwiz y contener `pack.toml`, `index.toml` y un `birb-pack.toml`:

```toml
category = "adventure"
subcategory = "exploration"
```

Ambos valores deben existir en `categories.json`. Un pack con el archivo ausente o inválido hace fallar el build y conserva los datos publicados anteriormente.

## Con el panel de administración

Abre `/admin`, ve a Packs, escribe `owner/repositorio` y pulsa Añadir. El panel valida el repositorio y hace commit en `sources.json`. Quitar funciona igual y el siguiente build borra los datos del pack.

## A mano

Edita `sources.json` (un array de `{ "repo": "owner/nombre", "branch": "opcional" }`) y haz commit.

## Actualizaciones

Un pack se reprocesa cuando cambia el `version` de `pack.toml`. El webhook de GitHub lanza el build justo después de un push que toca `pack.toml`, y una ejecución cada hora actúa como red de seguridad. Usa Forzar rebuild en el panel para regenerar todo.
