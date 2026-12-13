# Adicionar e remover um pack

## Requisitos

O repositório do pack deve ser público, usar packwiz e conter `pack.toml`, `index.toml` e um `birb-pack.toml`:

```toml
category = "adventure"
subcategory = "exploration"
```

Os dois valores precisam existir em `categories.json`. Um pack com arquivo ausente ou inválido falha o build e mantém os dados publicados anteriormente.

## Pelo painel admin

Abra `/admin`, vá em Packs, digite `owner/repositório` e clique em Adicionar. O painel valida o repositório e faz commit no `sources.json`. A remoção funciona igual, e o próximo build apaga os dados do pack.

## Manualmente

Edite o `sources.json` (um array de `{ "repo": "owner/nome", "branch": "opcional" }`) e faça commit.

## Atualizações

Um pack é reprocessado quando o `version` do `pack.toml` muda. O webhook do GitHub dispara o build logo após um push que altera o `pack.toml`, e uma execução horária serve de rede de segurança. Use Forçar rebuild no painel para regenerar tudo.
