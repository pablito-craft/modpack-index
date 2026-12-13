# Adding and removing a pack

## Requirements

The pack repository must be public, use packwiz, and contain `pack.toml`, `index.toml` and a `birb-pack.toml`:

```toml
category = "adventure"
subcategory = "exploration"
```

Both values must exist in `categories.json`. A pack with a missing or invalid file fails the build and keeps its previously published data.

## Through the admin panel

Open `/admin`, go to Packs, type `owner/repository` and press Add. The panel validates the repository and commits the change to `sources.json`. Remove works the same way and the next build deletes the pack data.

## By hand

Edit `sources.json` (an array of `{ "repo": "owner/name", "branch": "optional" }`) and commit.

## Updates

A pack is rebuilt when its `version` in `pack.toml` changes. The GitHub webhook triggers a build right after a push that touches `pack.toml`, and an hourly run acts as a safety net. Use Force rebuild in the panel to regenerate everything.
