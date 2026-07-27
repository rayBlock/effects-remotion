# Remotion effects, WebGPU, HTML-in-canvas, and transitions guide

Baseline: this repository currently runs Remotion `4.0.487`, `@remotion/effects` `4.0.487`, and `@remotion/transitions` `4.0.487`.

This document is source-grounded against the installed packages in this sandbox. Public Remotion docs are useful for usage examples, but several internals here are not fully documented publicly yet.

Primary source files used:

- `node_modules/remotion/dist/cjs/effects/effect-types.d.ts`
- `node_modules/remotion/dist/cjs/effects/create-effect.js`
- `node_modules/remotion/dist/cjs/effects/run-effect-chain.js`
- `node_modules/remotion/dist/cjs/effects/canvas-pool.js`
- `node_modules/remotion/dist/cjs/effects/gpu-device.js`
- `node_modules/remotion/dist/cjs/effects/Solid.js`
- `node_modules/remotion/dist/cjs/HtmlInCanvas.js`
- `node_modules/@remotion/transitions/dist/TransitionSeries.js`
- `node_modules/@remotion/transitions/dist/html-in-canvas-presentation.d.ts`
- `node_modules/@remotion/transitions/dist/types.d.ts`
- Local examples: `src/WebGPUPlayground.tsx`, `src/webgpu-signal-effect.ts`, `src/html-gpu-transition.ts`

## 1. Mental model

There are three related but different systems:

| system | what it does | source object | output |
|---|---|---|---|
| Canvas effects | Runs `effects={[...]}` over a canvas source. | `CanvasImageSource` | Canvas pixels |
| HTML-in-canvas | Captures a React/DOM subtree into a canvas source, then optionally runs effects. | DOM element captured as `ElementImage` | Canvas pixels |
| Transitions | Overlaps scenes at cut points, optionally capturing entering/exiting scenes. | Two React scene trees | Overlapped scene output |

Important distinction:

- `<Solid>` creates a colored canvas source and runs effects.
- `<HtmlInCanvas>` captures real DOM and runs effects.
- `makeHtmlInCanvasPresentation()` captures entering/exiting transition scenes and lets a custom shader draw between them.

In this repo:

- `src/webgpu-signal-effect.ts` demonstrates custom Remotion effects with `backend: "webgpu"`.
- `src/WebGPUPlayground.tsx` demonstrates DOM capture through `<HtmlInCanvas>`, WebGPU effects, and real `TransitionSeries`.
- `src/html-gpu-transition.ts` demonstrates a custom HTML-in-canvas transition presentation.

## 2. Effect contract

The core type is:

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

`createEffect()` wraps this definition and returns a factory:

```ts
const glow = createEffect<GlowParams, GlowState>({ ... });

<Solid effects={[glow({ radius: 12 })]} />;
```

`createEffect()` also injects a framework-level `disabled` field. Internally, the returned descriptor contains:

```ts
{
  definition,
  params,
  effectKey,
  memoized: false
}
```

### `calculateKey()`

`calculateKey(params)` is used for effect memoization and timeline/interactivity identity. Animated params usually must be included or Remotion may not know the effect changed. For expensive GPU setup reuse, use `setup()` state and persistent textures/pipelines instead of trying to hide animated params from `calculateKey()`.

### `schema`

`schema` drives Remotion Studio controls. This repo uses empty schemas for custom experiments, but a production driffs registry should expose typed params here.

## 3. Effect chain execution

The runner is `runEffectChain()`.

Execution model:

1. Disabled effects are filtered out.
2. Consecutive effects are grouped by backend.
3. Each backend gets a pooled pair of canvases.
4. Effects ping-pong through that pair: `source -> targetA -> targetB -> ...`.
5. Backend switches may create an `ImageBitmap` bridge.
6. Final canvas is drawn into the output 2D canvas.

Array order is literal:

```tsx
effects={[
  first(),
  second(),
  third(),
]}
```

means:

```txt
source -> first -> second -> third -> output
```

### Backend grouping

The chain groups only consecutive backend runs:

```txt
[2d, 2d, webgl2, webgl2, 2d, webgpu]
```

becomes:

```txt
2d run -> webgl2 run -> 2d run -> webgpu run
```

Every backend switch can cost a bridge. Avoid alternating backends repeatedly in hot preview paths.

### Canvas pool

`CanvasPool` allocates two canvases per backend per chain size. The pool is reused while dimensions stay stable. Changing `width` or `height` recreates the effect-chain state and runs cleanup.

This matters for preview smoothness:

- Stable dimensions are good.
- Reconfiguring canvas size every frame is bad.
- Mixing WebGL2 and WebGPU in one chain is expensive.

### Setup lifetime

`setup(target)` is cached by effect definition and target canvas. Use it for:

- WebGL programs
- WebGPU pipelines
- samplers
- uniform buffers
- reusable source/storage textures

Do not recreate GPU pipelines in `apply()` unless the render format or size actually changed.

## 4. Backends

### `2d`

Uses `CanvasRenderingContext2D`.

Good for:

- `drawImage()`
- simple transforms
- fills
- CPU pixel edits
- compositing modes

Weak for:

- large image processing loops
- multi-pass blur
- many samples per pixel

### `webgl2`

Uses WebGL2 and GLSL fragment shaders. Most official `@remotion/effects` modules are `webgl2`.

Good for:

- source texture warps
- procedural patterns
- color grading
- blur/glow passes
- shader transitions in `@remotion/transitions`

Common render requirement:

```ts
Config.setChromiumOpenGlRenderer("angle");
```

CLI equivalent:

```bash
npx remotion render src/index.ts WebGPUPlayground out/video.mp4 --gl=angle
```

### `webgpu`

Remotion core supports `backend: "webgpu"` in the effect contract. Official `@remotion/effects` in this install do not ship WebGPU effect modules. WebGPU is available for custom effects.

The runner requests one shared `GPUDevice` through `navigator.gpu.requestAdapter()` and `adapter.requestDevice()`. That device is cached globally.

Good for:

- WGSL render shaders
- compute shaders
- storage textures
- multi-pass command buffers
- source texture sampling
- GPU-generated procedural materials

Current caveats:

- Browser/WebGPU availability is required.
- Headless and cloud environments need careful testing.
- There is no built-in queue synchronization hook in the public effect contract; in practice, this repo has rendered correctly with command submission, but production should be conservative.
- WebGPU effects still output to a canvas that Remotion later draws to 2D output.

## 5. `<Solid>`

`<Solid>` creates a canvas source from a color and runs effects.

Source flow:

```txt
1x1 source canvas filled with color
-> runEffectChain()
-> output canvas
```

Use it for:

- generators
- procedural materials
- background plates
- effects that do not need DOM capture

Example:

```tsx
<Solid
  width={960}
  height={540}
  color="#071015"
  pixelDensity={1}
  effects={[
    webGpuComputeField({
      time: frame,
      progress,
      variant: 3,
      mix: 0.8,
    }),
  ]}
  style={{ width: "100%", height: "100%" }}
/>;
```

Preview recommendation:

- Use half-res or lower internal dimensions for heavy effects.
- CSS-scale the canvas to full frame.
- Use full-res only for final-quality render if needed.

## 6. `<HtmlInCanvas>`

`<HtmlInCanvas>` captures a DOM subtree into a canvas and runs effects on that captured image.

Source flow:

```txt
React children
-> DOM subtree inside a canvas placeholder
-> canvas.captureElementImage(element)
-> OffscreenCanvas drawElementImage()
-> runEffectChain()
-> displayed canvas
```

Support check requires:

- `ctx.drawElementImage`
- `canvas.requestPaint`
- `canvas.captureElementImage`
- `HTMLCanvasElement.prototype.transferControlToOffscreen`

If unavailable, Remotion throws:

```txt
HTML in Canvas is not supported. Two common causes: Chrome is older than version 148
(update Chrome), or the HTML-in-Canvas flag is disabled at
chrome://flags/#canvas-draw-element (enable it and restart Chrome).
```

### Basic usage

```tsx
<HtmlInCanvas
  width={960}
  height={540}
  pixelDensity={1}
  effects={[
    webGpuComputeField({
      time: frame,
      progress,
      variant: 1,
      mix: 0.9,
    }),
  ]}
  style={{ width: "100%", height: "100%" }}
>
  <div style={{ width: 960, height: 540 }}>
    <h1>Real DOM source</h1>
  </div>
</HtmlInCanvas>
```

### `onPaint`

`onPaint` lets you manually draw the captured DOM into the offscreen canvas before effects run:

```ts
onPaint={({ canvas, elementImage }) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.reset();
  ctx.drawElementImage(elementImage, 0, 0);
}}
```

If omitted, Remotion draws the `ElementImage` with `drawElementImage()` and writes the resulting transform back to the element.

### `onInit`

`onInit` is intended for initializing resources that need the first captured image or canvas. It may be async, but it must return a cleanup function.

```ts
onInit={async ({ canvas, elementImage }) => {
  // initialize resources
  return () => {
    // cleanup
  };
}}
```

### Nested capture is not allowed

`<HtmlInCanvas>` rejects nested capture:

```txt
<HtmlInCanvas> effects cannot be nested together.
Chrome will only display the outer effect.
Consider merging the effects into one if you can.
```

This matters for transitions:

- A transition presentation that captures a scene cannot safely wrap a scene that already contains `<HtmlInCanvas>`.
- This repo therefore uses regular `TransitionSeries` wipes between WebGPU scenes, and a separate pure-DOM transition lab for the custom HTML-in-canvas transition.

### Capture limits

Practical constraints:

- The element must be inside the viewport so Chrome has a paint record.
- Capture can time out if the first paint never arrives.
- CSS and DOM content are rasterized. After capture, the shader sees pixels, not semantic DOM nodes.
- Nested capture is blocked.
- Unsupported browser builds fail hard during render.

## 7. Authoring custom WebGPU effects

Local source: `src/webgpu-signal-effect.ts`.

Minimal shape:

```ts
export const customWebGpu = createEffect<Params, State>({
  type: "custom-webgpu",
  label: "Custom WebGPU",
  documentationLink: null,
  backend: "webgpu",
  schema: {},
  calculateKey: (params) => JSON.stringify(params),
  validateParams: (params) => {
    if (!Number.isFinite(params.time)) {
      throw new Error("time must be finite");
    }
  },
  setup: (target) => {
    const context = target.getContext("webgpu");
    if (!context) {
      throw new Error("Could not acquire WebGPU context");
    }

    return {
      context,
      format: null,
      configuredWidth: 0,
      configuredHeight: 0,
      pipeline: null,
      uniformBuffer: null,
    };
  },
  apply: ({ source, target, state, params, width, height, gpuDevice }) => {
    if (!gpuDevice) {
      throw new Error("No GPUDevice provided");
    }

    const device = gpuDevice as GPUDevice;
    const format = navigator.gpu.getPreferredCanvasFormat();

    if (target.width !== width) target.width = width;
    if (target.height !== height) target.height = height;

    if (
      state.format !== format ||
      state.configuredWidth !== width ||
      state.configuredHeight !== height
    ) {
      state.context.configure({
        device,
        format,
        alphaMode: "premultiplied",
      });
      state.format = format;
      state.configuredWidth = width;
      state.configuredHeight = height;
    }

    // Upload source, write uniforms, encode passes, submit.
  },
  cleanup: (state) => {
    state.uniformBuffer?.destroy();
  },
});
```

### Source upload

This repo uploads the current source into a `GPUTexture`:

```ts
device.queue.copyExternalImageToTexture(
  { source: source as ImageBitmap | HTMLCanvasElement | OffscreenCanvas },
  { texture: sourceTexture },
  sourceSize,
);
```

`source` can be:

- a canvas from `<Solid>`
- an offscreen/captured canvas from `<HtmlInCanvas>`
- an `ImageBitmap` bridge between backend runs

### Compute + render pass

`webGpuComputeField()` uses:

1. A compute pipeline writing a `rgba8unorm` storage texture.
2. A render pipeline sampling the storage texture plus source texture.
3. One command encoder with compute pass then render pass.

This pattern is the main WebGPU unlock for driffs:

```txt
source canvas -> source GPUTexture
compute shader -> storage GPUTexture
render shader samples source + storage -> target canvas
```

### Performance rules

Use these rules in preview:

- Keep WebGPU effect dimensions stable.
- Do not call `context.configure()` every frame.
- Reuse pipelines, samplers, buffers, and textures.
- Avoid mixing WebGL2 and WebGPU in the same hot effect chain.
- Render heavy GPU backgrounds at `0.5x` and scale up.
- Keep command buffers simple for Studio preview.

## 8. Official `@remotion/effects`

In this install, `@remotion/effects` official modules are `2d` or `webgl2`. None of the official effects are `webgpu`.

See `EFFECTS_DISSECTION.md` for the full catalog of 55 modules, backend classifications, cost, and novelty.

Important families:

| family | examples | driffs relevance |
|---|---|---|
| generator | `checkerboard`, `rings`, `gridlines`, `waves` | procedural backgrounds and masks |
| color-grade | `brightness`, `duotone`, `thermal-vision` | editor-native looks |
| optics | `blur`, `glow`, `fisheye`, `zoom-blur` | lens, depth, polish |
| texture | `noise-displacement`, `paper`, `shrinkwrap` | distinctive visual identity |
| temporal | `evolve`, `pixel-dissolve`, `shine` | transitions and reveals |
| spatial | `corner-pin`, `mirror`, `scale`, `translate` | layout manipulation |
| composite | `color-key` | keying and layer workflows |

## 9. `TransitionSeries`

`TransitionSeries` arranges scenes and cut-point effects.

Direct children must be only:

- `TransitionSeries.Sequence`
- `TransitionSeries.Transition`
- `TransitionSeries.Overlay`

Do not wrap `TransitionSeries.Transition` in your own React component. The source inspects direct child types. Use a function returning the transition element instead:

```tsx
const transitionCut = () => (
  <TransitionSeries.Transition
    timing={linearTiming({ durationInFrames: 30 })}
    presentation={wipe({ direction: "from-right" })}
  />
);

<TransitionSeries>
  <TransitionSeries.Sequence durationInFrames={120}>
    <SceneA />
  </TransitionSeries.Sequence>
  {transitionCut()}
  <TransitionSeries.Sequence durationInFrames={120}>
    <SceneB />
  </TransitionSeries.Sequence>
</TransitionSeries>
```

### Duration model

Transitions overlap scenes and shorten total duration.

Formula:

```txt
total = sum(sequence durations) - sum(transition durations)
```

This repo:

```ts
const SCENE_FRAMES = 170;
const TRANSITION_FRAMES = 30;
const SCENE_COUNT = 7;

export const WEBGPU_PLAYGROUND_FRAMES =
  SCENE_COUNT * SCENE_FRAMES - (SCENE_COUNT - 1) * TRANSITION_FRAMES;
```

### Official presentations

This install exports these from package paths:

- `fade`
- `slide`
- `wipe`
- `flip`
- `clock-wipe`
- `book-flip`
- `zoom-blur`
- `dreamy-zoom`
- `film-burn`
- `linear-blur`
- `zoom-in-out`
- `none`
- `iris`
- `dissolve`
- `ripple`
- `crosswarp`
- `cross-zoom`
- `swap`

Some are CSS/clip/transform presentations. Others use HTML-in-canvas and WebGL shader presentations internally.

## 10. HTML-in-canvas transition presentations

`@remotion/transitions` exports:

```ts
makeHtmlInCanvasPresentation(shader)
```

Contract:

```ts
export type HtmlInCanvasShaderDrawParams<Props> = {
  prevImage: ElementImage | null;
  nextImage: ElementImage | null;
  width: number;
  height: number;
  time: number;
  passedProps: Props;
};

export type HtmlInCanvasShader<Props> = (canvas: OffscreenCanvas) => {
  clear: () => void;
  cleanup: () => void;
  draw: (params: HtmlInCanvasShaderDrawParams<Props>) => void;
};
```

Local implementation: `src/html-gpu-transition.ts`.

Basic pattern:

```ts
const shader: HtmlInCanvasShader<Props> = (canvas) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No 2D context");

  return {
    clear: () => ctx.clearRect(0, 0, canvas.width, canvas.height),
    cleanup: () => undefined,
    draw: ({ prevImage, nextImage, width, height, time, passedProps }) => {
      canvas.width = width;
      canvas.height = height;
      ctx.clearRect(0, 0, width, height);

      // In this Remotion convention:
      // prevImage is the incoming scene.
      // nextImage is the outgoing scene.
      if (nextImage) ctx.drawElementImage(nextImage, 0, 0, width, height);
      if (prevImage) {
        // clip/reveal/draw incoming scene
        ctx.drawElementImage(prevImage, 0, 0, width, height);
      }
    },
  };
};

export const customTransition = makeHtmlInCanvasPresentation(shader);
```

Then:

```tsx
<TransitionSeries.Transition
  timing={linearTiming({ durationInFrames: 24 })}
  presentation={customTransition({
    accent: "#fff07c",
    effects: [
      webGpuComputeField({
        time: 1,
        progress: 0.5,
        variant: 2,
        mix: 0.14,
      }),
    ],
  })}
/>;
```

### Effects on transition presentations

`makeHtmlInCanvasPresentation()` accepts `effects` in its props. After the shader draws into the offscreen transition canvas, Remotion runs `runEffectChain()` on that canvas.

So the model is:

```txt
outgoing scene capture + incoming scene capture
-> custom transition draw into OffscreenCanvas
-> effects chain
-> final transition canvas
```

This is exactly what `src/html-gpu-transition.ts` plus `TransitionLabScene` demonstrates.

### Important nesting rule

Do not use an HTML-in-canvas transition to wrap scenes that already contain `<HtmlInCanvas>`. The transition itself captures the scene subtree. If that subtree includes nested HTML-in-canvas capture, first paint may stall or Remotion may reject the nested capture.

In this repo:

- Main WebGPU scenes contain `<HtmlInCanvas>`.
- Therefore main inter-scene transitions use regular `wipe()` presentations.
- The custom HTML-in-canvas transition is showcased in a pure-DOM lab scene.

## 11. Current showcase capabilities

Composition: `WebGPUPlayground`.

Files:

- `src/WebGPUPlayground.tsx`: 7-scene reel, `TransitionSeries`, DOM capture shots, custom transition lab.
- `src/webgpu-signal-effect.ts`: custom WebGPU effect definitions.
- `src/html-gpu-transition.ts`: custom HTML-in-canvas transition presentation.
- `remotion.config.ts`: render settings for `angle`, HTML-in-canvas, concurrency.

Covered:

| capability | where |
|---|---|
| DOM -> canvas capture | `GpuHtmlSurface` / `<HtmlInCanvas>` |
| Source DOM before/after | `RawHtmlPreview` in `DomLensScene` |
| WebGPU source texture sampling | `webGpuComputeField` render pass |
| WebGPU compute pass | `computeShader` in `src/webgpu-signal-effect.ts` |
| Storage texture write | `ensureFieldTexture()` + compute pass |
| Multi-pass command buffer | compute pass + render pass |
| WebGPU effect variants | `variant` param |
| Real `TransitionSeries` structure | `WebGPUPlayground` root |
| Custom HTML-in-canvas transition | `src/html-gpu-transition.ts` |
| Effects applied to transition canvas | `labTransition()` passes `effects` into `sliceBloomTransition()` |
| driffs track bridge | `RegistryScene` and registry cards |

Not fully covered yet:

- Persistent feedback across frames.
- WebGPU transition that directly captures scenes already using `<HtmlInCanvas>`.
- Full official `@remotion/effects` visual catalog in the WebGPU reel.
- Audio-reactive effect driving.
- Editor UI controls bound to Remotion effect schemas.

## 12. driffs integration model

driffs has an animation track result like:

```ts
type AnimationTrackResult = {
  opacity: number;
  scale: number;
  translateX: number;
  translateY: number;
  rotate: number;
  blur: number;
};
```

Natural bridge:

```txt
AnimationTrackResult
-> registry adapter
-> Remotion EffectDescriptor params
-> effects={[...]}
```

Suggested registry shape:

```ts
type EffectRegistryItem = {
  id: string;
  family:
    | "generator"
    | "color-grade"
    | "optics"
    | "texture"
    | "temporal"
    | "spatial"
    | "composite";
  backend: "2d" | "webgl2" | "webgpu";
  sourceMode: "creates-pixels" | "transforms-source";
  params: Record<string, ParamSpec>;
  factory: (params: Record<string, unknown>) => EffectDescriptor<unknown>;
};
```

Param classes:

| class | examples | bridge difficulty |
|---|---|---|
| progress-like `0..1` | `progress`, `phase`, `amount`, `mix`, `intensity` | easy |
| absolute pixels | `radius`, `offsetX`, `blockSize`, `lineWidth` | needs range mapping |
| angles/degrees | `angle`, `rotation`, `lightAngle` | needs unit convention |
| counts | `samples`, `slats`, `passes`, `rows`, `columns` | quantized, should not animate every frame unless intended |
| colors | `startColor`, `endColor`, `keyColor` | usually keyframe or preset, not raw track |
| GPU/runtime | `variant`, texture size, workgroup strategy | registry/runtime concern |

Recommended bridge:

```ts
function mapTrackToEffectParams(track: AnimationTrackResult) {
  return {
    progress: track.opacity,
    mix: track.opacity,
    scale: interpolateValue(track.scale, [0.5, 2], [0, 1]),
    offsetX: track.translateX,
    rotate: track.rotate,
    blurRadius: track.blur,
  };
}
```

Do not bind every track value to every effect. Each registry item should declare which track dimensions it consumes.

## 13. Performance and render settings

Current config:

```ts
Config.setChromiumOpenGlRenderer("angle");
Config.setAllowHtmlInCanvasEnabled(true);
Config.setConcurrency(1);
Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
```

Why:

- `angle` stabilizes WebGL2 effects in Chrome rendering.
- `allowHtmlInCanvas` enables the browser APIs needed for capture.
- `concurrency=1` avoids context pressure while experimenting with WebGL2, WebGPU, and HTML-in-canvas.
- JPEG frame format is usually lighter for opaque video frames.

CLI examples:

```bash
bun run dev

npx remotion still src/index.ts WebGPUPlayground out/check.png \
  --frame=775 \
  --gl=angle \
  --chrome-mode=chrome-for-testing

npx remotion render src/index.ts WebGPUPlayground out/webgpu.mp4 \
  --gl=angle \
  --chrome-mode=chrome-for-testing
```

For Lambda/cloud:

- Expect no real GPU unless the environment explicitly supports it.
- WebGL may use software backends such as `swangle`.
- WebGPU support is not guaranteed.
- Reduce concurrency and memory pressure first.
- Keep effect chain backend switches minimal.

## 14. Troubleshooting

### WebGL2 context failure

Error:

```txt
Failed to acquire WebGL2 context for canvas effect.
```

Fix:

- CLI: `--gl=angle`
- Config: `Config.setChromiumOpenGlRenderer("angle")`
- Studio advanced render setting: OpenGL render backend `angle`

### WebGL context lost

Error:

```txt
WebGL context was lost during canvas effect rendering.
```

Likely causes:

- too many heavy WebGL/WebGPU canvases
- high concurrency
- large effect dimensions
- backend switching and texture pressure

Fixes:

- lower concurrency
- reduce internal effect resolution
- avoid stacking many heavy effects
- keep preview quality separate from final quality

### HTML-in-canvas unsupported

Error:

```txt
HTML in Canvas is not supported...
```

Fix:

- use Chrome-for-Testing/new Chrome
- enable HTML-in-canvas flag if needed
- ensure `Config.setAllowHtmlInCanvasEnabled(true)`

### First paint timeout

Error:

```txt
waiting for first paint after canvas resize
```

Common causes:

- nested `<HtmlInCanvas>`
- captured element outside viewport
- transition captures a scene that already uses HTML-in-canvas
- browser capture APIs did not produce paint event

Fix:

- avoid nested capture
- keep captured subtree visible
- split custom transition demos into pure-DOM scenes
- use regular transitions around scenes that already contain `<HtmlInCanvas>`

### WebGPU unavailable

Error:

```txt
WebGPU is not available in this environment
```

Fix:

- use a Chrome build with `navigator.gpu`
- do not assume Lambda/headless environments support WebGPU
- provide a WebGL2/2D fallback for production registry items

## 15. Practical rules for this repo

Use `<Solid>` when:

- generating procedural background material
- source DOM is irrelevant
- you want cheapest effect source

Use `<HtmlInCanvas>` when:

- the effect must read actual React/DOM layout pixels
- text, alpha, transforms, or CSS boxes matter
- you need to demonstrate HTML-in-canvas capability

Use `TransitionSeries.Transition` when:

- you need actual overlap timing
- the transition should shorten the total duration
- you want Studio timeline semantics

Use `TransitionSeries.Overlay` when:

- the overlay should sit on top of a cut point
- total duration should not shorten
- the effect does not need to mix entering/exiting scenes

Use `makeHtmlInCanvasPresentation()` when:

- the transition needs outgoing and incoming DOM captures
- scenes being captured are pure DOM or otherwise safe to capture
- you want a custom canvas/WebGL/2D transition draw

Avoid:

- nesting `<HtmlInCanvas>`
- using HTML-in-canvas transitions around scenes that already contain `<HtmlInCanvas>`
- mixing many WebGL2 and WebGPU effects in one hot preview chain
- changing canvas dimensions every frame
- reconfiguring WebGPU context every frame

## 16. Current verification commands

Known-good checks after the current implementation:

```bash
bun run lint

npx remotion compositions src/index.ts \
  --gl=angle \
  --chrome-mode=chrome-for-testing

npx remotion still src/index.ts WebGPUPlayground out/webgpu-ts-775b.png \
  --frame=775 \
  --gl=angle \
  --chrome-mode=chrome-for-testing

npx remotion render src/index.ts WebGPUPlayground out/webgpu-transition-lab-smoke.mp4 \
  --frames=740-799 \
  --gl=angle \
  --chrome-mode=chrome-for-testing
```

Current composition metadata:

```txt
WebGPUPlayground
30 FPS
1920x1080
1010 frames
33.67 seconds
```

