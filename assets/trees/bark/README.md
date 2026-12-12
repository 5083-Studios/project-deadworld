# Bark textures — local CC0 asset library

This directory is the distribution location for the tree pilot. **No image files have been imported yet.** The source catalog is committed; it contains only CC0 1.0 sources with individual links and visual-proxy notes. All downloaded assets must be inspected and verified before distribution.

## Prepare the assets

From the repository root on surface/tree-pilot:

```sh
python -m pip install Pillow
python tools/vegetation/import_bark.py
```

This attempts automatic acquisition for 17 families. The cactus requires selecting the matching body-only albedo and normal from [TextureCan Plants 0006](https://www.texturecan.com/details/257/) (CC0, [license](https://www.texturecan.com/terms/)). Extract the 1K maps archive, confirm the normal convention, then run:

```sh
python tools/vegetation/import_bark.py --manual green-succulent-epidermis PATH_TO_BODY_COLOR PATH_TO_BODY_NORMAL
```

Append `--normal-dx` only if the selected normal is DirectX (Y-down). The importer supports manual fallback for any exact source in sources.json if the provider's automatic endpoint fails. Do not substitute an unverified source or label an arbitrary file CC0. The importer records a user-supplied source association for manual files; it cannot independently establish copyright. Recheck all source licenses and remove any unsuitable map.

A complete install contains 18 subdirectories, each with `albedo.png` (512×512), `normal.png` (256×512 OpenGL Y-up), and `provenance.json`. Source archives are not required in the game.

```sh
python tools/vegetation/import_bark.py --verify
python -m http.server 8000
```

Verification must report 18/18 before considering the library complete. Review seam, normal-map direction, actual visual suitability and trunk/branch mapping in http://localhost:8000/tools/vegetation/tree-preview.html. Commit the processed images and provenance only after those checks, not the downloaded archives. The preview never downloads third-party images; if a pair is missing or invalid, it explicitly uses a flat diagnostic color.

## Licensing

Sources: Poly Haven (https://polyhaven.com/license), ambientCG (https://docs.ambientcg.com/license/), CC0 Materials (https://cc0materials.com/faq), TextureCan (https://www.texturecan.com/terms/). These providers state CC0 1.0 redistribution rights. The source catalog records the individual asset source. A future source substitution requires new verified provenance. CC0 dedication: https://creativecommons.org/publicdomain/zero/1.0/.

No image or license claim should be inferred from the existence of a preset. No textures, generated substitutes or non-CC0 third-party imagery are included in this code-only stage.
