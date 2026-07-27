# Remotion effects dissection for driffs Phase 2

Source baseline: local `remotion-effects-showcase` on Remotion `4.0.487`, `@remotion/effects` `4.0.487`, `@remotion/transitions` `4.0.487`.

Backend classification is from installed source, not public docs:

- Effect modules: `node_modules/@remotion/effects/dist/esm/*.mjs`
- Effect contract: `node_modules/remotion/dist/cjs/effects/effect-types.d.ts`
- Chain runner: `node_modules/remotion/dist/cjs/effects/run-effect-chain.js`
- HTML-in-canvas capture: `node_modules/remotion/dist/cjs/HtmlInCanvas.js`
- Showcase custom effects/transitions: `src/Composition.tsx`

## 1. Effect catalog

`@remotion/effects` exports 55 modules in this install. The showcase imports 53; `paper` and `roughen-edges` are exported but not currently used in the original long showcase. `backend` below is the actual `definition.backend` in source. Several WebGL effects use a tiny 2D canvas to parse CSS colors, but their actual render backend remains `webgl2`.

| name | backend | family | gen-or-filter | does | animatable params | cost | novelty |
|---|---|---|---|---|---|---|---|
| `barrel-distortion` | webgl2 | optics | TRANSFORMS source texture | Bends UVs radially for barrel/pincushion lens distortion. | `amount` | medium - single shader pass | commodity |
| `blur` | webgl2 | optics | TRANSFORMS source texture | Gaussian blur with horizontal/vertical passes. | `radius`, `horizontal`, `vertical` | heavy - two-pass blur shader | commodity |
| `brightness` | 2d | color-grade | TRANSFORMS source texture | Adds/subtracts RGB brightness via CPU pixel data. | `amount` | medium - `getImageData`/`putImageData` over all pixels | commodity |
| `burlap` | webgl2 | texture | TRANSFORMS source texture | Adds woven fiber displacement/roughness. | `amount`, `size`, `roughness`, `seed`, `color` | medium - single procedural shader | distinctive |
| `checkerboard` | webgl2 | generator | CREATES pixels | Procedural checkerboard with optional alpha mask. | `cellSize`, `gap`, `angle`, `offsetX`, `offsetY`, `maskToSourceAlpha`; colors are static/list params | medium - single procedural shader | commodity |
| `chromatic-aberration` | webgl2 | optics | TRANSFORMS source texture | Offsets RGB channels by amount/angle. | `amount`, `angle` | medium - multi-sample color channel shader | commodity |
| `color-key` | webgl2 | composite | TRANSFORMS source texture | Keys out a target color with smoothness and spill suppression. | `similarity`, `smoothness`, `spillSuppression`; `keyColor` usually static | medium - single shader with color distance | distinctive |
| `contour-lines` | webgl2 | generator | CREATES pixels | Generates contour/topographic line fields, optionally masked by source alpha. | `lineWidth`, `spacing`, `scale`, `complexity`, `smoothness`, `seed`, `offsetX`, `offsetY`, `opacity`, `maskToSourceAlpha`; `lineColor` static | medium - procedural noise/line shader | distinctive |
| `contrast` | 2d | color-grade | TRANSFORMS source texture | Multiplies contrast around mid-gray via CPU pixel data. | `amount` | medium - `getImageData`/`putImageData` over all pixels | commodity |
| `corner-pin` | webgl2 | spatial | TRANSFORMS source texture | Perspective maps source into four UV corner points. | `topLeft`, `topRight`, `bottomRight`, `bottomLeft` | medium - projective shader | distinctive |
| `dot-grid` | webgl2 | generator | CREATES pixels | Generates a dot grid. | `dotSize`, `gridSize`, `invert` | medium - single procedural shader | commodity |
| `drop-shadow` | webgl2 | optics | TRANSFORMS source texture | Creates blurred offset shadow from source alpha. | `radius`, `offsetX`, `offsetY`, `opacity`; `color` usually static | heavy - blur/shadow shader path | commodity |
| `duotone` | webgl2 | color-grade | TRANSFORMS source texture | Maps luminance to dark/light colors with threshold. | `threshold`; colors usually static | medium - single color-map shader | commodity |
| `emboss` | webgl2 | texture | TRANSFORMS source texture | Relief/emboss line shading over source. | `amount`, `size`, `lineWidth`, `depth`, `angle`, `lightAngle`, `offset` | medium - neighborhood/sample shader | commodity |
| `evolve` | webgl2 | temporal | TRANSFORMS source texture | Directional dissolve/reveal driven by progress and feather. | `progress`, `feather`; `direction` usually static | medium - progress mask shader | distinctive |
| `fisheye` | webgl2 | optics | TRANSFORMS source texture | Fisheye lens warp around center. | `fieldOfView`, `center`, `radius`, `zoom` | medium - UV warp shader | commodity |
| `glow` | webgl2 | optics | TRANSFORMS source texture | Extracts highlights, blurs them, composites glow. | `radius`, `intensity`, `threshold`; `color` usually static | heavy - extraction + two blur passes + composite | commodity |
| `grayscale` | 2d | color-grade | TRANSFORMS source texture | Draws source with CSS grayscale filter. | `amount` | light - single 2D draw with filter | commodity |
| `gridlines` | webgl2 | generator | CREATES pixels | Procedural perspective grid lines/background. | `gridSize`, `lineWidth`, `rotation`, `rotationX`, `rotationY`, `perspective`, `offsetX`, `offsetY`, `maskToSourceAlpha`; colors static | medium - perspective procedural shader | distinctive |
| `halftone` | webgl2 | texture | TRANSFORMS source texture | Converts source into dot halftone pattern. | `dotSize`, `dotSpacing`, `rotation`, `offsetX`, `offsetY`, `invert`; `shape`, `colorMode` static-ish | medium - procedural sample shader | distinctive |
| `halftone-linear-gradient` | webgl2 | generator | CREATES pixels | Creates halftone dot-size gradient, optionally using source color/alpha. | `firstStopDotSize`, `secondStopDotSize`, `firstStopPosition`, `secondStopPosition`, `gridSize`, `maskToSourceAlpha`; `colorMode` static-ish | medium - procedural shader | distinctive |
| `hue` | 2d | color-grade | TRANSFORMS source texture | Draws source with CSS hue-rotate filter. | `degrees` | light - single 2D draw with filter | commodity |
| `invert` | 2d | color-grade | TRANSFORMS source texture | Draws source with CSS invert filter. | `amount` | light - single 2D draw with filter | commodity |
| `light-trail` | webgl2 | temporal | TRANSFORMS source texture | Smears bright pixels along a direction with decay. | `direction`, `distance`, `intensity`, `decay`, `threshold`, `samples`; `color` static | heavy - shader loop over samples | distinctive |
| `linear-gradient` | webgl2 | generator | CREATES pixels | Creates a UV linear gradient. | `start`, `end`; colors static | medium - single procedural shader | commodity |
| `linear-gradient-tint` | webgl2 | color-grade | TRANSFORMS source texture | Tints source by a UV gradient. | `start`, `end`, `amount`; colors static | medium - single shader | commodity |
| `linear-progressive-blur` | webgl2 | optics | TRANSFORMS source texture | Blur amount varies along a linear field. | `start`, `end`, `startBlur`, `endBlur` | heavy - two-pass variable-radius blur | distinctive |
| `lines` | webgl2 | generator | CREATES pixels | Procedural line stripe generator, optional source alpha mask. | `thickness`, `gap`, `angle`, `offset`, `maskToSourceAlpha`; `direction`, colors static | medium - single procedural shader | commodity |
| `mirror` | webgl2 | spatial | TRANSFORMS source texture | Mirrors source around horizontal/vertical split. | `position`, `invert`; `direction` static | medium - UV remap shader | commodity |
| `noise` | webgl2 | texture | TRANSFORMS source texture | Adds procedural noise to source. | `amount`, `seed`, `premultiply` | medium - single noise shader | commodity |
| `noise-displacement` | webgl2 | optics | TRANSFORMS source texture | Warps source with multi-pass procedural noise field. | `center`, `radius`, `strength`, `seed`, `grainSize`, `passes`, `blur`, `feather`, `biasDirection`, `biasAmount` | heavy - nested shader loops over passes and blur taps | distinctive |
| `paper` | webgl2 | texture | TRANSFORMS source texture | Paper/fiber/crumple/fold/drops shader with generated noise texture. | `amount`, `contrast`, `roughness`, `fiber`, `fiberSize`, `crumples`, `crumpleSize`, `folds`, `foldCount`, `drops`, `fade`, `seed`, `scale`; colors static | heavy - complex procedural shader + noise texture | distinctive |
| `pattern` | webgl2 | generator | CREATES pixels | Tiles/crops/wraps source as repeated pattern. | `scale`, crop values, `gapX`, `gapY`, `offsetU`, `offsetV`, row/column offsets/every, `wrap`; `origin` static | medium - UV tiling shader | distinctive |
| `pixel-dissolve` | webgl2 | temporal | TRANSFORMS source texture | Pixel-cell dissolve with rows/columns/seed/feather. | `progress`, `columns`, `rows`, `seed`, `feather` | medium - grid mask shader | distinctive |
| `pixelate` | webgl2 | texture | TRANSFORMS source texture | Quantizes UVs into blocks. | `blockSize` | medium - single shader | commodity |
| `radial-progressive-blur` | webgl2 | optics | TRANSFORMS source texture | Blur amount varies over rotated radial ellipse. | `center`, `width`, `height`, `rotation`, `start`, `startBlur`, `endBlur` | heavy - two-pass variable-radius blur | distinctive |
| `rings` | webgl2 | generator | CREATES pixels | Procedural concentric rings, optional source alpha mask. | `center`, `thickness`, `gap`, `offset`, `maskToSourceAlpha`; colors static | medium - single procedural shader | commodity |
| `roughen-edges` | webgl2 | texture | TRANSFORMS source texture | Roughens source alpha edges with procedural noise. | `amount`, `border`, `scale`, `seed` | medium - single shader plus generated noise texture | distinctive |
| `saturation` | 2d | color-grade | TRANSFORMS source texture | Draws source with CSS saturate filter. | `amount` | light - single 2D draw with filter | commodity |
| `scale` | 2d | spatial | TRANSFORMS source texture | Scales source about center. | `scale`, `horizontal`, `vertical` | light - 2D transform + drawImage | commodity |
| `scanlines` | webgl2 | texture | TRANSFORMS source texture | Adds scanline pattern/noise to source. | `amount`, `spacing`, `thickness`, `offset`, `premultiply` | medium - single shader | commodity |
| `shine` | webgl2 | temporal | TRANSFORMS source texture | Animated diagonal shine/halo sweep. | `progress`, `angle`, `haloSigma`, `coreSigma`, `haloIntensity`, `coreIntensity` | medium - single shader | distinctive |
| `shrinkwrap` | webgl2 | temporal | TRANSFORMS source texture | Wrinkle/shrinkwrap distortion and highlights. | `amount`, `displacement`, `highlightIntensity`, `wrinkleDensity`, `edgeTension`, `phase`, `seed` | heavy - procedural wrinkle shader | distinctive |
| `speckle` | webgl2 | texture | TRANSFORMS source texture | Adds speckle/dust noise. | `density`, `size`, `randomness` | medium - single procedural shader | commodity |
| `thermal-vision` | webgl2 | color-grade | TRANSFORMS source texture | Maps luminance to thermal palette. | `amount`; `palette` static-ish | medium - color map shader | commodity |
| `tint` | 2d | color-grade | TRANSFORMS source texture | Overlays tint color with source-atop composite. | `amount`; `color` usually static | light - drawImage + fillRect composite | commodity |
| `translate` | 2d | spatial | TRANSFORMS source texture | Offsets source in pixels or UV. | `x`, `y` or `u`, `v` | light - single drawImage offset | commodity |
| `tv-signal-off` | webgl2 | texture | TRANSFORMS source texture | Analog TV shutoff/signal collapse. | `amount` | medium - single shader | distinctive |
| `venetian-blinds` | webgl2 | temporal | TRANSFORMS source texture | Reveals/hides source through slats. | `progress`, `slats`; `direction` static | medium - mask shader | commodity |
| `vignette` | webgl2 | optics | TRANSFORMS source texture | Darkens/lightens edges around center. | `amount`, `radius`, `feather`, `roundness`, `center`; color/mode static | medium - single shader | commodity |
| `wave` | webgl2 | temporal | TRANSFORMS source texture | Sine-wave source displacement. | `phase`, `amplitude`, `wavelength`; `direction` static | medium - UV warp shader | commodity |
| `waves` | webgl2 | generator | CREATES pixels | Procedural repeated waves, optional source alpha mask. | `thickness`, `gap`, `angle`, `offset`, `amplitude`, `wavelength`, `phase`, `maskToSourceAlpha`; colors/direction static | medium - procedural shader | distinctive |
| `white-noise` | webgl2 | texture | CREATES pixels | Generates white noise field. | `amount`, `seed` | medium - single procedural shader | commodity |
| `zigzag` | webgl2 | generator | CREATES pixels | Procedural zigzag pattern, optional source alpha mask. | `thickness`, `gap`, `angle`, `offset`, `amplitude`, `wavelength`, `maskToSourceAlpha`; colors/direction static | medium - procedural shader | commodity |
| `zoom-blur` | webgl2 | optics | TRANSFORMS source texture | Samples source along rays from a center. | `amount`, `center`, `samples` | heavy - shader loop over samples | commodity |

## 2. Contract and composition model

### Effect contract

The public type is in `node_modules/remotion/dist/cjs/effects/effect-types.d.ts`.

Key shapes:

```ts
export type Backend = "2d" | "webgl2" | "webgpu";

export type EffectApplyParams<P, S> = {
  source: CanvasImageSource;
  target: HTMLCanvasElement;
  state: S;
  params: P;
  width: number;
  height: number;
  gpuDevice: unknown | null;
  flipSourceY: boolean;
};

export type EffectDefinition<P, S = unknown> = {
  type: string;
  label: string;
  documentationLink: string | null;
  backend: Backend;
  calculateKey: (params: P) => string;
  setup: (target: HTMLCanvasElement) => S;
  apply: (params: EffectApplyParams<P, S>) => void;
  cleanup: (state: S) => void;
  schema: InteractivitySchema;
  validateParams: (params: P) => void;
};
```

`createEffect()` lives in `node_modules/remotion/dist/cjs/effects/create-effect.js`. It wraps the definition and returns a factory producing an `EffectDescriptor`. It also injects a framework-level `disabled` boolean and folds `disabled` into `effectKey`.

### Chain model

The chain runner is `node_modules/remotion/dist/cjs/effects/run-effect-chain.js`.

Operational model:

- `effects` are filtered for `!params.disabled`.
- Consecutive effects are grouped by `definition.backend` using `groupByBackend`.
- Each backend run gets a pooled canvas pair and ping-pongs `source -> target` for each effect.
- Backend switches may bridge through `createImageBitmap()`. The source code avoids direct WebGL canvas `drawImage()` into another backend because it can force GPU readback/finish.
- WebGL uploads use `flipSourceY` handling. Direct 2D-to-WebGL keeps a DOM canvas and flips; `ImageBitmap` bridges opt out.
- After all passes, the final target is drawn to the output 2D canvas.
- There is no explicit chain depth limit in the runner, but depth multiplies canvas memory, context pressure, texture uploads, and backend bridge cost.

Order semantics are literal array order: `effects={[a(), b(), c()]}` means `source -> a -> b -> c -> output`.

### Minimal custom 2D effect

The showcase has four real 2D custom effects in `src/Composition.tsx`:

- `signalShards`: lines 180-231
- `radarSweep`: lines 233-310
- `sliceMap`: lines 312-364
- `panelCascade`: lines 366-437

Minimal pattern:

```ts
import { createEffect, EffectApplyParams } from "remotion";

type Params = { phase?: number };

export const custom2d = createEffect<Params, null>({
  type: "dev.driffs.custom2d",
  label: "Custom 2D",
  documentationLink: null,
  backend: "2d",
  schema: {},
  calculateKey: (params) => JSON.stringify(params),
  setup: () => null,
  cleanup: () => undefined,
  validateParams: () => undefined,
  apply: ({ source, target, width, height, params }: EffectApplyParams<Params, null>) => {
    const ctx = target.getContext("2d");
    if (!ctx) throw new Error("Could not create 2D context");
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(source, 0, 0, width, height);
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = "rgba(255, 240, 124, 0.5)";
    ctx.fillRect((params.phase ?? 0) * width, 0, 80, height);
  },
});
```

### Minimal custom WebGL2 effect

Use an official WebGL module as the reliable template, for example `node_modules/@remotion/effects/dist/esm/barrel-distortion.mjs` or `node_modules/@remotion/effects/dist/esm/noise-displacement.mjs`.

Skeleton:

```ts
import { createEffect, EffectApplyParams, Internals } from "remotion";

type Params = { amount?: number };
type State = {
  gl: WebGL2RenderingContext;
  program: WebGLProgram;
  texture: WebGLTexture;
  vao: WebGLVertexArrayObject;
  uSource: WebGLUniformLocation | null;
  uAmount: WebGLUniformLocation | null;
};

export const customWebgl = createEffect<Params, State>({
  type: "dev.driffs.customWebgl",
  label: "Custom WebGL2",
  documentationLink: null,
  backend: "webgl2",
  schema: {},
  calculateKey: (params) => JSON.stringify(params),
  validateParams: () => undefined,
  setup: (target) => {
    const gl = target.getContext("webgl2", { premultipliedAlpha: true });
    if (!gl) throw Internals.createWebGL2ContextError("custom WebGL2 effect");
    // Compile vertex/fragment shaders, create quad VAO, texture, uniforms.
    return { gl, program, texture, vao, uSource, uAmount };
  },
  apply: ({ source, target, width, height, state, params, flipSourceY }) => {
    const { gl, program, texture, vao } = state;
    gl.viewport(0, 0, width, height);
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flipSourceY);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.uniform1i(state.uSource, 0);
    gl.uniform1f(state.uAmount, params.amount ?? 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  },
  cleanup: (state) => {
    state.gl.deleteTexture(state.texture);
    state.gl.deleteProgram(state.program);
    state.gl.deleteVertexArray(state.vao);
  },
});
```

### HTML-in-canvas capture

The capture implementation is `node_modules/remotion/dist/cjs/HtmlInCanvas.js`.

Requirements and flow:

- Support check requires `ctx.drawElementImage`, `canvas.requestPaint`, `canvas.captureElementImage`, and `transferControlToOffscreen`.
- `<HtmlInCanvas>` renders a `<canvas>` containing a `<div>` subtree.
- The placeholder canvas is marked `layoutSubtree = true`.
- On paint, Remotion calls `captureElementImage(element)`.
- Default paint draws the captured `ElementImage` to an offscreen canvas via `drawElementImage`.
- Then `runEffectChain()` runs against that offscreen canvas.
- Nested `<HtmlInCanvas>` is rejected: source throws `'<HtmlInCanvas> effects cannot be nested together...'`.

`<Solid>` is not DOM capture. It creates a 1x1 source canvas, fills it with color, and runs the effect chain into its output canvas. See `node_modules/remotion/dist/cjs/effects/Solid.js`.

This showcase mostly uses `<Solid effects={[...]}>` in the `EffectCanvas` helper, so those examples are canvas/effect-chain previews. The `@remotion/transitions` WebGL presentations use HTML-in-canvas internally to capture entering/exiting React children as `ElementImage`s.

## 3. Transitions

Official presentations exported by `@remotion/transitions` in this install:

| name | mechanism | driven-by | cost |
|---|---|---|---|
| `fade` | CSS opacity on `AbsoluteFill` | `presentationProgress`, `presentationDirection`, timing | light |
| `slide` | CSS `transform: translateX/Y(...)` | `presentationProgress`, direction prop, timing | light |
| `wipe` | CSS `clipPath: polygon(...)` plus optional styles | `presentationProgress`, direction prop, timing | light |
| `flip` | CSS 3D transform with perspective/rotateX/Y | `presentationProgress`, direction prop, timing | light-medium |
| `clock-wipe` | CSS/SVG path `clipPath` pie reveal | `presentationProgress`, width/height props, timing | light-medium |
| `iris` | CSS/SVG path `clipPath` circle reveal | `presentationProgress`, width/height props, timing | light-medium |
| `none` | No built-in visual; wrapper styles only | `presentationDirection`; user reads `useTransitionProgress()` | light |
| `book-flip` | HTML-in-canvas capture + WebGL2 shader | `u_time` from `presentationProgress`, direction prop | medium |
| `cross-zoom` | HTML-in-canvas capture + WebGL2 shader | `u_time`, `strength`; shader loop to 40 | heavy |
| `crosswarp` | HTML-in-canvas capture + WebGL2 shader | `u_time` | medium |
| `dissolve` | HTML-in-canvas capture + WebGL2 shader | `u_time`, line/hot/spread params | medium-heavy |
| `dreamy-zoom` | HTML-in-canvas capture + WebGL2 shader | `u_time`, `rotation`, `scale` | medium |
| `film-burn` | HTML-in-canvas capture + WebGL2 shader | `u_time`, `seed`; procedural loops | heavy |
| `linear-blur` | HTML-in-canvas capture + WebGL2 shader | `u_time`, `intensity`; nested blur sampling | heavy |
| `ripple` | HTML-in-canvas capture + WebGL2 shader | `u_time`, amplitude/speed | medium |
| `swap` | HTML-in-canvas capture + WebGL2 shader | `u_time`, reflection/perspective/depth | medium-heavy |
| `zoom-blur` | HTML-in-canvas capture + WebGL2 shader | `u_time`, aspect/rotation; sample loop | heavy |
| `zoom-in-out` | HTML-in-canvas capture + WebGL2 shader | `u_time` | medium |

Showcase custom transition wrappers in `src/Composition.tsx`:

| name | mechanism | driven-by | cost |
|---|---|---|---|
| `prismShred` | wrapper around official `wipe()` with CSS `filter`/`boxShadow`; not a custom shader | `presentationProgress` through `wipe`, seed chooses direction | light |
| `ribbonFold` | wrapper around official `wipe()` with CSS filters; not a custom shader | `presentationProgress` through `wipe`, seed chooses direction | light |
| `pixelStorm` | wrapper around official `slide()` with CSS filters; not a custom shader | `presentationProgress` through `slide`, seed chooses direction | light |

`TransitionSeries` model:

- `TransitionSeries.Sequence` is a timed content block with `durationInFrames`.
- `TransitionSeries.Transition` inserts an overlap between adjacent sequences. It receives a `timing` and an optional `presentation`.
- `TransitionSeries.Overlay` renders independently for a duration and optional offset.
- `TransitionTiming` supplies `getDurationInFrames({ fps })` and `getProgress({ frame, fps })`.
- Presentation components receive `presentationProgress`, `presentationDirection`, `presentationDurationInFrames`, `onElementImage`, `onUnmount`, and `bothEnteringAndExiting`.

Relevant types: `node_modules/@remotion/transitions/dist/types.d.ts` and `node_modules/@remotion/transitions/dist/TransitionSeries.d.ts`.

## 4. Cost and substrate reality

### GPU substrates

Official effect modules:

- `webgl2`: 46 modules
- `2d`: 9 modules
- `both`: 0 official modules in this package
- `webgpu`: 0 official modules in `@remotion/effects` `4.0.487`

The WebGL2 effects acquire live WebGL2 contexts and compile GLSL programs in source. Example markers: `target.getContext("webgl2")`, `gl.createShader`, `FRAGMENT_SHADER`, `gl.texImage2D`, `gl.drawArrays`.

The 2D effects acquire `target.getContext("2d")` and use `drawImage`, `ctx.filter`, `getImageData`, `putImageData`, transforms, or fills.

Top 5 heaviest official effects:

1. `paper` - complex procedural shader, noise texture generation, multiple loops for fiber/crumple/folds/drops.
2. `noise-displacement` - nested shader loops over `passes` and blur taps; supports up to 12 passes.
3. `glow` - extract pass, horizontal blur, vertical blur, composite pass.
4. `linear-progressive-blur` / `radial-progressive-blur` - two-pass variable-radius Gaussian blur with kernel loops.
5. `blur` / `zoom-blur` / `light-trail` - blur is two-pass; zoom/light-trail are sample-loop shaders. Exact ordering depends on radius/samples.

Top heaviest transition presentations:

- `linear-blur` - nested sample loops.
- `cross-zoom` and `zoom-blur` - repeated samples.
- `film-burn` - procedural burn/noise loops.

### Current showcase config

`remotion.config.ts`:

```ts
Config.setChromiumOpenGlRenderer("angle");
Config.setAllowHtmlInCanvasEnabled(true);
Config.setConcurrency(1);
Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
```

Why it matters:

- `angle` avoids the WebGL2 acquisition failure seen with canvas effects in this project.
- `allowHtmlInCanvas` enables the Chrome canvas-draw-element APIs used by `<HtmlInCanvas>` and HTML-in-canvas transitions.
- `concurrency=1` lowers simultaneous WebGL context/memory pressure. The project previously hit WebGL context loss in Studio.
- `jpeg` means final renders are not alpha-safe. Use PNG/prores with alpha if transparency matters.

Batch/Lambda implications:

- Lambda/headless rendering is more fragile for WebGL2 context count and memory.
- If no GPU is available, use Remotion's software GL path (`swangle`) or a Chromium backend that supports WebGL2 in the target environment.
- Lower concurrency for WebGL-heavy compositions. WebGL context loss is a real failure mode, not just a performance issue.

### WebGPU status in 4.0.487

Preview-only/contract-only from this package audit:

- `Backend` type includes `"webgpu"` in `node_modules/remotion/dist/cjs/effects/effect-types.d.ts`.
- `runEffectChain()` has a `webgpu` branch and calls `getGpuDevice()`.
- `HtmlInCanvas` comments mention WebGPU in `onInit`.
- No exported `@remotion/effects` module in `node_modules/@remotion/effects/dist/esm/*.mjs` declares `backend: "webgpu"`.
- No `@remotion/transitions` presentation in this package uses WebGPU.

For driffs: treat WebGPU as not available for registry items in this version unless driffs authors its own experimental backend and owns the browser/rendering constraints.

## 5. driffs fit and the param bridge

Prompt baseline for driffs:

- Already has CSS transform tracks.
- Already has clip-path transitions.
- Has a few shader items.
- Animation track system evaluates to `AnimationTrackResult`: numbers for `opacity`, `scale`, `translate`, `rotate`, `blur`.

### Fit by family

| family | driffs current coverage | net-new value from Remotion effects | registry note |
|---|---|---|---|
| generator | mostly net-new | Procedural plates: grids, rings, lines, waves, gradients, patterns, contour fields. | Strong fit for B2B motion graphics and non-stock backgrounds. |
| color-grade | partially covered by CSS/filter concepts | CPU/WebGL canvas-grade chain can be baked into rendered pixels. | Commodity but useful as universal per-layer effects. |
| optics | partially covered by blur and some shaders | Lens warps, progressive blur, glow, chromatic aberration, drop shadow, zoom blur. | High value, but also high cost. Needs render safety presets. |
| texture | mostly net-new | Burlap, paper, scanlines, halftone, speckle, TV signal, emboss. | Strong "editor effect registry" value. Distinguishes from basic CSS editors. |
| temporal | mostly net-new | Progress-driven pixel dissolve, evolve, blinds, shine, shrinkwrap, trails. | Best bridge to driffs track system because many expose `progress`/`phase`. |
| spatial | partly covered by CSS-transform tracks | Canvas-space corner pin, mirror, UV patterning, source-space scale/translate. | Useful where transforms must be part of texture before downstream effects. |
| composite | partly covered by clip/mask concepts | Color key and source-alpha masked generators. | Needs a clear layer/matte mental model in driffs UI. |

### Natural seam

Remotion wants an `EffectsProp`: an ordered array of `EffectDescriptor<unknown>`.

driffs should not expose raw Remotion constructors directly to the editor. The clean seam is:

```ts
type DriffsEffectRegistryItem = {
  id: string;
  family: "generator" | "color-grade" | "optics" | "texture" | "temporal" | "spatial" | "composite";
  backend: "2d" | "webgl2";
  defaultParams: Record<string, unknown>;
  paramSchema: DriffsParamSchema;
  resolveFrameParams: (ctx: {
    frame: number;
    fps: number;
    track: AnimationTrackResult;
    staticParams: Record<string, unknown>;
  }) => Record<string, unknown>;
  toRemotionEffect: (params: Record<string, unknown>) => EffectDescriptor<unknown>;
};
```

The track system should drive `resolveFrameParams()`, not the Remotion effect directly. That lets driffs normalize units, clamp ranges, and swap implementations later.

### Progress-like params, easy bridge

These map naturally from a normalized track/curve value:

- `progress`: `evolve`, `pixel-dissolve`, `shine`, `venetian-blinds`
- `phase`: `wave`, `waves`, `shrinkwrap`, custom `radarSweep`, `sliceMap`, `panelCascade`
- `amount` when normalized: `barrel-distortion`, `brightness`, `grayscale`, `invert`, `tint`, `thermal-vision`, `tv-signal-off`, `vignette`, `noise`
- `opacity`-like: `opacity`, `intensity`, `threshold`, `feather`, `decay` when normalized/clamped
- `center` as normalized `[0, 1]` point: fisheye, zoom blur, vignette, radial blur, noise-displacement

### Absolute/count/angular params, need mapping

These should not be wired blindly to a generic `0..1` track:

- Pixels: `radius`, `blockSize`, `dotSize`, `dotSpacing`, `gridSize`, `spacing`, `thickness`, `gap`, `lineWidth`, `offsetX`, `offsetY`, `distance`, `endBlur`, `startBlur`
- Degrees: `angle`, `rotation`, `rotationX`, `rotationY`, `lightAngle`, `hue.degrees`, `biasDirection`
- Counts: `samples`, `passes`, `slats`, `columns`, `rows`, `foldCount`
- UV vectors/corners: `topLeft`, `topRight`, `bottomRight`, `bottomLeft`, `start`, `end`, crop values, `offsetU`, `offsetV`
- Colors/palettes: usually static design params, not animation-track params
- Booleans/enums: `direction`, `horizontal`, `vertical`, `invert`, `maskToSourceAlpha`, `premultiply`, `colorMode`, `shape`, `sampling`, `wrap`

### Bridge from `AnimationTrackResult`

Current `AnimationTrackResult` fields can drive a subset immediately:

- `opacity` -> effect `amount`, `progress`, `intensity`, `opacity`
- `scale` -> `scale`, pattern `scale`, paper `scale`, zoom-like amounts after mapping
- `translate.x/y` -> `offsetX/Y`, `x/y`, `center` perturbation, pattern offsets
- `rotate` -> `angle`, `rotation`, hue degrees, grid rotation
- `blur` -> `radius`, `startBlur`, `endBlur`, zoom blur `amount`

The biggest risk: one `AnimationTrackResult` is too semantically generic. `blur: 12` can mean CSS blur pixels, progressive blur radius, zoom blur amount, glow radius, or light-trail distance. driffs needs per-effect param adapters with units and clamps.

## 6. Gaps and limits

- No shipped WebGPU effects in `@remotion/effects` `4.0.487`, despite the backend type existing.
- WebGL2 effects require a live WebGL2-capable Chromium backend. Headless/Lambda/software rendering must be tested with `swangle` or equivalent settings.
- WebGL context loss is a real failure mode. This showcase uses `concurrency=1` because context loss was observed during canvas effect rendering.
- `<HtmlInCanvas>` cannot be nested. Source throws when an ancestor HTML-in-canvas context exists.
- HTML-in-canvas capture requires Chrome support for `drawElementImage`, `requestPaint`, `captureElementImage`, and `transferControlToOffscreen`.
- HTML-in-canvas capture can fail when an element has no paint record, for example outside the viewport during render.
- Effects on `<Img>` force a canvas path and require numeric `width`/`height`; some native image props conflict with effects.
- Chaining has no explicit hard depth limit, but every additional pass costs a canvas ping-pong, texture upload, shader pass, or backend bridge. Mixed 2D/WebGL stacks can trigger `createImageBitmap` bridges and readback pressure.
- Final output is copied back to a 2D canvas. This is convenient for composition but matters for performance and alpha handling.
- Some "generator" effects still sample source alpha when `maskToSourceAlpha` or `colorMode: "source"` is enabled. Registry UI should label these as source-aware generators, not pure independent sources.
- Transparency depends on render image format and effect alpha behavior. This showcase is configured for JPEG, so it is not an alpha-preserving reference.
- The showcase custom transitions are not true HTML-in-canvas custom transitions; they are wrappers around `wipe()`/`slide()` CSS presentations.
- Official HTML-in-canvas transition shaders are powerful but costlier than CSS transitions and rely on the same capture substrate.

Version notes for `4.0.487`:

- `paper` is exported by the package but not imported in this showcase.
- `roughen-edges` is also exported by the package and is new relative to the earlier `4.0.486` audit.
- `Backend` includes `webgpu`, but no official package effect uses it.
- `@remotion/transitions` includes both CSS/clip-path presentations and WebGL HTML-in-canvas presentations.
- The package source uses `webgl2` consistently for shader effects, not WebGL1.

## 7. WebGPU custom effect probe

This section was added after bumping the sandbox from `4.0.486` to `4.0.487` in lockstep.

### Files added

| file | role |
|---|---|
| `src/webgpu-signal-effect.ts` | Custom `createEffect()` factory with `backend: "webgpu"`, WGSL shader, lazy pipeline setup, source upload, render pass, and cleanup. |
| `src/WebGPUPlayground.tsx` | 180-frame composition using `<Solid effects={[webGpuSignal(...)]}>` with animated `time`, `intensity`, and `bend` params. |
| `src/Root.tsx` | Registers the new `WebGPUPlayground` composition. |

### Contract used

Source-verified paths in `4.0.487`:

- `node_modules/remotion/dist/cjs/effects/effect-types.d.ts` defines `Backend = '2d' | 'webgl2' | 'webgpu'` and passes `gpuDevice: unknown | null` into `EffectApplyParams`.
- `node_modules/remotion/dist/cjs/effects/gpu-device.js` caches one device via `navigator.gpu.requestAdapter()` then `adapter.requestDevice()`.
- `node_modules/remotion/dist/cjs/effects/run-effect-chain.js` detects webgpu runs, awaits `getGpuDevice()`, and passes that device into each effect `apply()`.
- `node_modules/remotion/dist/cjs/effects/canvas-pool.js` validates that `navigator.gpu` exists for webgpu backend canvases, but does not create the WebGPU context. The effect owns `target.getContext("webgpu")`.

Implementation notes:

- `setup(target)` grabs `target.getContext("webgpu")` and returns scratch state.
- `apply()` narrows `gpuDevice as GPUDevice`, configures the canvas context with `alphaMode: "premultiplied"`, uploads the external source with `copyExternalImageToTexture()`, then runs one WGSL fullscreen triangle-list render pass.
- The source upload must use the source's real dimensions, not the composition dimensions. `<Solid>` can hand the effect a smaller source canvas; copying `width x height` caused `OperationError: Copy rect is out of bounds of external image`.
- The source texture needed `GPUTextureUsage.RENDER_ATTACHMENT` in addition to `TEXTURE_BINDING | COPY_DST` on Chrome/Dawn, otherwise Studio warned: `Destination texture needs to have CopyDst and RenderAttachment usage`.
- `@webgpu/types` was added for TypeScript, and `tsconfig.json` now includes `types: ["web", "@webgpu/types"]` plus `lib: ["es2017"]` because the existing code uses `Object.values`.

### Verification

| check | command / method | result |
|---|---|---|
| latest version | `npm view remotion version` | `4.0.487` |
| install | `bun install` after lockstep package bump | installed `remotion` and all `@remotion/*` packages at `4.0.487` |
| type/lint | `bun run lint` | passed |
| bundle | `bun run build` | passed |
| Studio, system Chrome | `bun run dev -- --port=3002`, opened `http://localhost:3002/WebGPUPlayground` with Chrome + `--enable-unsafe-webgpu` | composition loaded, one 1920x1080 canvas, no WebGPU console errors after texture usage fix |
| still | `npx remotion still src/index.ts WebGPUPlayground out/webgpu-still.png --frame=30 --gl=angle --chrome-mode=chrome-for-testing` | passed; still is visibly nonblank with WGSL bands/scanlines/sparks |
| short render | `npx remotion render src/index.ts WebGPUPlayground out/webgpu-playground.mp4 --frames=0-59 --gl=angle --chrome-mode=chrome-for-testing` | passed; 1920x1080, 30fps, 60 frames, 2 seconds |

Output files:

- `out/webgpu-still.png`
- `out/webgpu-playground.mp4`

### HTML-in-canvas status during this probe

Initial `WebGPUPlayground` used `<HtmlInCanvas effects={[webGpuSignal(...)]}>` to feed a live React/HTML plate into WebGPU. In system Chrome Studio, this failed before WebGPU ran:

`HTML in Canvas is not supported. Two common causes: Chrome is older than version 148 (update Chrome), or the HTML-in-Canvas flag is disabled at chrome://flags/#canvas-draw-element...`

The same system Chrome did expose `navigator.gpu` and `canvas.getContext("webgpu")`, so this was specifically the HTML-in-canvas substrate, not WebGPU itself. The working composition was switched to `<Solid>` to isolate and prove Remotion's native WebGPU effect hook. CLI still/render used `--chrome-mode=chrome-for-testing`, which downloaded Chrome for Testing `149.0.7790.0`; the working render path did not depend on HTML-in-canvas.

### Async capture finding

`run-effect-chain.js` does not explicitly drain WebGPU work with `device.queue.onSubmittedWorkDone()`.

Observed source flow:

- effect `apply()` returns synchronously after the custom effect calls `device.queue.submit(...)`;
- `runEffectChain()` then reaches `outCtx.drawImage(lastTarget, 0, 0, width, height)` for the final 2D output copy;
- there is no `onSubmittedWorkDone` search hit in `node_modules/remotion/dist/cjs/effects/*`.

Practical result for this minimal render: Studio, still, and a 60-frame render all produced correct nonblank output. That means the current browser path either makes the WebGPU canvas visible in time for `drawImage()` or implicitly synchronizes enough for this case. It should not be treated as a guaranteed contract for heavier multi-pass WebGPU effects until Remotion explicitly drains the queue or documents the synchronization behavior.

### What the hook makes easy

- WebGPU gets a real framework-managed `GPUDevice`; custom effects do not need their own async device bootstrap.
- The effect contract matches the existing `createEffect()` model, so registry composition and `effects={[...]}` ordering stay consistent.
- A single WGSL render pass works in Studio and headless render once Chrome for Testing is used.

### What is painful or missing

- No first-party `backend: "webgpu"` effect exists to copy.
- `gpuDevice` is typed `unknown`, so every effect author must add WebGPU types and narrow locally.
- `setup()` cannot build the pipeline because it does not receive the device; pipeline setup has to be lazy inside `apply()`.
- The final Remotion output still copies through a 2D canvas. That is convenient, but it makes synchronization and alpha behavior important.
- HTML-in-canvas and WebGPU are separately gated browser capabilities. A browser can support WebGPU but still fail HTML-in-canvas.
- Premultiplied alpha is easy to get wrong. This probe kept output effectively opaque and configured `alphaMode: "premultiplied"`.

### Where WebGPU could beat WebGL2 for driffs

- Compute-style effects: particle fields, cellular simulations, reaction-diffusion, optical-flow-like buffers, histogram/luminance analysis, and multi-frame feedback are much more natural in WebGPU than WebGL2 fragment-only pipelines.
- Heavy multi-pass material systems: combining several procedural textures, masks, blurs, and compositing steps can be expressed with cleaner resource/bind-group structure than the current WebGL2 modules, especially if Remotion later exposes stable queue synchronization and reusable device resources.
