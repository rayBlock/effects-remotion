# Remotion effects showcase

Standalone Remotion sandbox for evaluating `@remotion/effects`, `@remotion/transitions`, HTML-in-canvas capture, and custom WebGPU effects for the driffs effect-registry work.

## Commands

Install dependencies:

```console
bun install
```

Start Studio:

```console
bun run dev
```

List compositions:

```console
npx remotion compositions src/index.ts --gl=angle --chrome-mode=chrome-for-testing
```

Smoke-render the WebGPU transition lab:

```console
npx remotion render src/index.ts WebGPUPlayground out/webgpu-transition-lab-smoke.mp4 --frames=740-799 --gl=angle --chrome-mode=chrome-for-testing
```

## Docs

- `EFFECTS_DISSECTION.md`: source-level catalog of official effects, backends, costs, transition mechanisms, and driffs fit.
- `WEBGPU_CAPABILITIES.md`: compact WebGPU capability map and current sandbox coverage.
- `REMOTION_EFFECTS_WEBGPU_HTML_CANVAS_GUIDE.md`: full working guide for Remotion canvas effects, HTML-in-canvas, transitions, custom WebGPU effects, render settings, and driffs integration.

## Runtime

The sandbox is configured with `--gl=angle`, `allowHtmlInCanvas`, and `concurrency=1`. Keep those defaults for local verification; WebGL/WebGPU context loss is much more likely when rendering concurrent canvas-heavy frames.

## License

Remotion's license may require a company license for some entities. See the Remotion license terms.
