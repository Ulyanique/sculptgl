# Environment maps (IBL)

Builtin PBR environments live in `app/resources/environments/*.png`.
They are **octahedral LogLuv atlases** (with a blur-level pyramid), not
plain equirectangular images — see `directionToUV()` / `decodeLUV()` /
`toUVMipmap()` in `src/render/shaders/glsl/pbr.glsl` for the exact
format the shader expects.

Regenerate or add one from a Radiance HDR equirectangular image
(e.g. from HDRI Haven / Poly Haven) with the zero-dependency Node
script that replaced the old Windows-only `envmap.exe`:

```
node tools/gen-envmap.mjs image.hdr -s 512 -o app/resources/environments/my_env_1k.png
```

It prints the matching spherical-harmonics coefficients; paste the
`sph: [...]` line into the new entry in
`ShaderPBR.environments` (`src/render/shaders/ShaderPBR.js`) together
with the PNG `path` (and tweak `exposure` to taste).

Options: `-s/--size` atlas width (power of two, default 512 → PNG is
W×2W), `--exposure <f>` HDR multiplier, `--sph-only` to skip the PNG.

Conventions: equirect centre = +Z, right of centre = +X, up = +Y
(PNG and SH coefficients are mutually consistent under this mapping).
Levels 1–5 of the atlas are bilinear downsamples of level 0 (a
Gaussian-ish blur approximation, like the old tool). 8-bit LogLuv is
lossy on extremely saturated colours — fine for photographic HDRIs.

Unit tests for the converter (HDR parsing, octahedral/LogLuv
round-trips, SH projection, atlas layout) live in
`test/envmap.test.mjs` (`npm run test:unit`).
