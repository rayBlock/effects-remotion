# WebGPU capability map for driffs

This is a working-notes companion to `WebGPUPlayground`.

## What WebGPU enables

| capability | what it means in video/effects | driffs value | sandbox status |
|---|---|---|---|
| WGSL fragment shaders | Fullscreen pixel shaders like WebGL2, but in WGSL and on WebGPU resources. | Modern shader registry path; cleaner future than GLSL/WebGL. | Implemented in `webGpuSurface`; needs more debugging before it is the primary visual path. |
| Source texture sampling | Upload previous canvas output and sample/warp it in the shader. | Lens warps, liquify, refraction, chromatic offsets, distortion transitions. | Implemented in code; visually backed by current compute/composite path. |
| Compute shaders | Run GPU workgroups that write storage textures/buffers before rendering. | Big unlock: particles, cellular fields, simulations, analysis, procedural materials. | Render-proven in `webGpuComputeField`. |
| Storage textures | Compute writes directly into a texture that a render pass samples. | Multi-pass effects without CPU readback. | Render-proven. |
| Multi-pass command encoding | Encode compute pass + render pass in one command buffer. | Material pipelines, prepasses, masks, bloom pyramids, analysis passes. | Render-proven. |
| Large parallel pixel operations | Per-pixel/cell computation across the whole frame. | Data mosaics, edge fields, masks, procedural UI textures. | Render-proven through compute field variants. |
| Progress-driven transition matter | Animate canvas/WebGPU effect params at cut points. | Native driffs transition overlays driven from the same transition registry as CSS/clip-path presets. | Implemented through `TransitionSeries` plus a dedicated HTML-in-canvas custom transition lab. |
| Captured-scene GPU transitions | Capture outgoing/incoming HTML scenes and combine them through a canvas transition surface, then post-process with GPU effects. | Custom transition registry beyond CSS/clip-path presets; useful for branded wipes, shreds, folds, bloom, and data reveals. | Implemented in `src/html-gpu-transition.ts` for pure DOM transition scenes. Not used around scenes that already contain `<HtmlInCanvas>` because nested capture stalls/fails in this stack. |
| Feedback across frames | Reuse previous frame state for trails/simulations. | Fluid, particles, temporal smear, heat maps, persistent motion graphics. | Not implemented. Needs explicit texture lifetime/state semantics inside Remotion render determinism. |

## Strong ideas for driffs

| idea | why WebGPU is the right substrate |
|---|---|
| Particle typography fields | Compute shader can update thousands of particles from text masks, then render them in one pass. |
| Data material generator | Compute writes live grids, pulses, signal maps, heat fields, and interface textures for B2B motion graphics. |
| Real displacement/refraction stack | Fragment shader samples source multiple times with vector fields and chromatic offsets. |
| Simulation transitions | Cut points become physical events: shockwaves, dissolves, magnetic fields, pressure waves. |
| GPU mask prepass | Compute or render pass creates a matte, then later passes use it for reveal, blur, glow, or color. |
| Source analysis effects | GPU computes luminance/edge/density fields from a source layer before stylizing it. |
| Multi-pass bloom/glow at scale | WebGPU can organize pyramids/intermediate textures more cleanly than ad hoc WebGL2 shaders. |
| Future editor previews | One device can back many effects; in an editor, this can become a shared GPU effect runtime. |

## Current composition coverage

`src/WebGPUPlayground.tsx` now shows a seven-scene reel:

- `capability map`: WebGPU compute material over Remotion canvas source plates.
- `source texture sampling`: source-aware procedural plates plus WebGPU material treatment.
- `compute generated material`: explicit compute pass -> storage texture -> render pass.
- `data mosaic`: parallel pixel-field look using the same compute substrate.
- `source/raw comparison`: split-screen proof that the effect can transform a real captured HTML source, not only procedural color.
- `registry cards`: how a driffs-style registry can expose params, costs, and binding hints.
- `custom transition lab`: `TransitionSeries` uses ordinary wipes between main scenes, then a pure-DOM lab scene demonstrates a custom HTML-in-canvas transition surface with a WebGPU effect chain.

`src/webgpu-signal-effect.ts` now contains:

- `webGpuComputeField`: render-proven compute + render pipeline.
- `webGpuSurface` presets: fragment-mode experiments for signal, liquid lens, data mosaic, field synth, and portal wipe. These compile in TS and are kept for iteration, but the composition currently favors the render-proven compute path.

## Open technical questions

- `run-effect-chain.js` still does not explicitly await `device.queue.onSubmittedWorkDone()` before copying the WebGPU target to 2D output.
- HTML-in-canvas plus WebGPU needs Chrome-for-Testing/new Chrome; system Chrome can support WebGPU while failing HTML-in-canvas capture.
- Nested capture is the practical transition limit: wrapping a scene that already uses `<HtmlInCanvas>` in another HTML-in-canvas transition can stall waiting for first paint. Keep custom captured transitions around pure DOM scenes, or build a custom compositor that owns both captures.
- For driffs, params need a registry adapter: normalized progress/phase/intensity params are easy, but compute texture size, workgroup scale, source sampling mode, and persistent state need explicit schema.
