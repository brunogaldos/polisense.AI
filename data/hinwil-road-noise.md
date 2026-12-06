# Hero data (public/data/)

- `hinwil-road-noise.json`: the layers of the home page hero (`components/home/HeroLayers.tsx`). Parcel 8333,
  Hinwil, Switzerland, from a stored screening run of the Polisense product: road noise by day from the FOEN road
  noise model (sonBASE, 2021 file), homes from the FSO building register, streets, railway and buildings from
  OpenStreetMap (ODbL). Coordinates are in the pane's SVG units (800 wide).
- `hinwil-road-noise.webp`: the finished stack as a still, for phones and `prefers-reduced-motion`.
- `arequipa-relief.json`: ground heights of the "How it works" map (`components/home/screeningScene.ts`), every
  5 px of the 800 x 560 map, from Copernicus GLO-30.

All are generated outside this repo (they need the product backend and its data): the hero JSON by
`export_web.py` and the still by `final.mjs` in the mockups folder `hero-hinwil/`, and the Arequipa relief by
`arequipa_relief.py` in the mockups folder `paper-scenes/`. Do not edit them by hand; generate them again.
