import { useEffect, useRef, useState } from "react";

import {
  atkinsonDither,
  bayerDither,
  floydSteinbergDither,
  palettes,
  type Color,
  type PaletteName,
} from "@/lib/ditherkit";

const FRAMES = [
  { src: "frames/f8.jpg", label: "Grid, 0:08" },
  { src: "frames/f34.jpg", label: "Lap 1 lead" },
  { src: "frames/f62.jpg", label: "Lap 2" },
  { src: "frames/f96.jpg", label: "Lap 3" },
  { src: "frames/f121.jpg", label: "Final straight" },
];

const ALGORITHMS = {
  "floyd-steinberg": floydSteinbergDither,
  atkinson: atkinsonDither,
  bayer: bayerDither,
} as const;
type Algorithm = keyof typeof ALGORITHMS;

// The site's own phosphor palette next to ditherkit's presets.
const PHOSPHOR: Color[] = [
  { r: 11, g: 15, b: 12 },
  { r: 30, g: 58, b: 40 },
  { r: 57, g: 255, b: 106 },
  { r: 244, g: 255, b: 247 },
];
const PALETTES: Record<string, Color[]> = {
  phosphor: PHOSPHOR,
  ...(palettes as Record<PaletteName, Color[]>),
};

const SCALE = 3; // one dithered pixel per 3×3 screen pixels

/** Real frames from the winning cloud recording, dithered in the browser with ditherkit. */
export function FrameLab() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [frame, setFrame] = useState(1);
  const [algorithm, setAlgorithm] = useState<Algorithm>("atkinson");
  const [palette, setPalette] = useState("phosphor");

  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.src = import.meta.env.BASE_URL + FRAMES[frame].src;
    img.onload = () => {
      const c = canvas.current;
      if (cancelled || !c) return;
      const w = Math.round(img.width / SCALE);
      const h = Math.round(img.height / SCALE);
      const small = document.createElement("canvas");
      small.width = w;
      small.height = h;
      const sctx = small.getContext("2d")!;
      sctx.drawImage(img, 0, 0, w, h);
      const data = sctx.getImageData(0, 0, w, h);
      ALGORITHMS[algorithm](data.data, w, h, PALETTES[palette]);
      sctx.putImageData(data, 0, 0);
      c.width = w * SCALE;
      c.height = h * SCALE;
      const ctx = c.getContext("2d")!;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(small, 0, 0, c.width, c.height);
    };
    return () => {
      cancelled = true;
    };
  }, [frame, algorithm, palette]);

  const chip = (on: boolean) =>
    `px-[1ch] ${on ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-primary"}`;

  return (
    <div className="flex flex-col gap-4">
      <canvas
        ref={canvas}
        className="block aspect-video w-full bg-secondary [image-rendering:pixelated]"
        aria-label={`Frame "${FRAMES[frame].label}" dithered with ${algorithm} in the ${palette} palette`}
      />
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 text-muted-foreground">frame</span>
          {FRAMES.map((f, i) => (
            <button key={f.src} className={chip(i === frame)} onClick={() => setFrame(i)}>
              {f.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 text-muted-foreground">algorithm</span>
          {(Object.keys(ALGORITHMS) as Algorithm[]).map((a) => (
            <button key={a} className={chip(a === algorithm)} onClick={() => setAlgorithm(a)}>
              {a}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 text-muted-foreground">palette</span>
          {Object.keys(PALETTES).map((p) => (
            <button key={p} className={chip(p === palette)} onClick={() => setPalette(p)}>
              {p}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
