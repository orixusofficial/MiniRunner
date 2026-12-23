# Mini Runner effects

Mini Runner serves the official Effekseer for WebGL 1.80.8 JavaScript and WebAssembly locally from `public/effekseer`. Only the browser runtime and the exported effects are part of the game bundle. The Windows editor is used offline for authoring.

The shared WebGL pass draws the Three.js scene first, then Effekseer with the same camera matrices and depth buffer. It resets Three.js's GL bindings after an Effekseer draw. Effects use unlit sprites and alpha or additive blending. The runtime has a 950-instance and 1,250-quad budget, with at most ten live effect handles on desktop and seven on compact or touch devices.

## Author and export

```powershell
bun effects/author.mjs 'C:/path/to/Effekseer/Tool/bin/Effekseer.exe'
```

The script generates editable XML `.efkproj` files and the original sprite masks in a temporary folder, then uses the official 1.80.8 exporter to write `.efk` binaries and textures to `public/effects`. Running it without the editor path generates the editable projects only. Open the projects from the printed directory so the relative texture files resolve.

The runtime release is listed under [Effekseer for WebGL](https://effekseer.github.io/en/download.html). See [the runtime license](../public/effekseer/LICENSE.txt).

## Gameplay event contract

Subscribe to `run.subscribeEvents` for start, gate, obstacle, coin, battle approach, battle hit, victory, and defeat. Events carry their actual world-space positions and applicable crowd counts. The event subscription returns an unsubscribe function. A future audio manager can consume the same stream independently of the effects pass.

The four cosmetic coin pickups trigger a sparkle and reset with the level.
