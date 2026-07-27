import { makeHtmlInCanvasPresentation, type HtmlInCanvasShader } from "@remotion/transitions";

type SliceBloomTransitionProps = {
  accent?: string;
  slices?: number;
  slant?: number;
  softness?: number;
};

const clamp01 = (value: number) => Math.max(0, Math.min(value, 1));

const hexToRgb = (hex: string) => {
  const cleaned = hex.startsWith("#") ? hex.slice(1) : hex;
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return [255, 240, 124] as const;
  }

  return [
    parseInt(cleaned.slice(0, 2), 16),
    parseInt(cleaned.slice(2, 4), 16),
    parseInt(cleaned.slice(4, 6), 16),
  ] as const;
};

const sliceBloomShader: HtmlInCanvasShader<SliceBloomTransitionProps> = (canvas) => {
  const ctx = canvas.getContext("2d", { colorSpace: "srgb" });

  if (!ctx) {
    throw new Error("Could not acquire 2D context for sliceBloomTransition.");
  }

  const drawScene = (image: ElementImage | null, width: number, height: number) => {
    if (!image) {
      return;
    }

    ctx.drawElementImage(image, 0, 0, width, height);
  };

  return {
    clear: () => ctx.clearRect(0, 0, canvas.width, canvas.height),
    cleanup: () => undefined,
    draw: ({ prevImage, nextImage, width, height, time, passedProps }) => {
      const progress = clamp01(time);
      const slices = Math.max(6, Math.round(passedProps.slices ?? 13));
      const slant = (passedProps.slant ?? 0.18) * height;
      const softness = passedProps.softness ?? 0.14;
      const [r, g, b] = hexToRgb(passedProps.accent ?? "#fff07c");

      canvas.width = width;
      canvas.height = height;
      ctx.clearRect(0, 0, width, height);

      // Remotion's HTML-in-canvas presentations provide the incoming scene as
      // prevImage and the outgoing scene as nextImage.
      drawScene(nextImage ?? prevImage, width, height);

      for (let index = 0; index < slices; index++) {
        const phase = index / slices;
        const reveal = clamp01((progress - phase * softness) / (1 - softness * 0.3));
        const eased = 1 - Math.pow(1 - reveal, 3);
        const sliceWidth = width / slices + width * 0.08;
        const x = -width * 0.14 + eased * (width * 1.24) + phase * width * 0.08;
        const yJitter = Math.sin(index * 1.7 + progress * 5.2) * height * 0.018;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x + index * (width / slices), -slant + yJitter);
        ctx.lineTo(x + index * (width / slices) + sliceWidth, -slant + yJitter);
        ctx.lineTo(x + index * (width / slices) + sliceWidth - slant, height + slant + yJitter);
        ctx.lineTo(x + index * (width / slices) - slant, height + slant + yJitter);
        ctx.closePath();
        ctx.clip();
        ctx.globalAlpha = clamp01(reveal * 1.18);
        drawScene(prevImage ?? nextImage, width, height);
        ctx.restore();

        const edge = x + index * (width / slices) - slant * 0.5;
        const alpha = Math.sin(clamp01(reveal) * Math.PI) * 0.62;
        if (alpha > 0.01) {
          const gradient = ctx.createLinearGradient(edge - 60, 0, edge + 80, 0);
          gradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
          gradient.addColorStop(0.52, `rgba(${r}, ${g}, ${b}, ${alpha})`);
          gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
          ctx.fillStyle = gradient;
          ctx.fillRect(edge - 80, 0, 180, height);
        }
      }

      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${Math.sin(progress * Math.PI) * 0.08})`;
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = "source-over";
    },
  };
};

export const sliceBloomTransition = makeHtmlInCanvasPresentation(sliceBloomShader);
