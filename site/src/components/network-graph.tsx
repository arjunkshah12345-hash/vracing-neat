import { useMemo, useState } from "react";

import network from "@/data/network.json";

type Node = { id: number; type: string; depth: number; label: string };
type Edge = { from: number; to: number; w: number };

const W = 920;
const H = 560;
const PAD_X = 150;
const PAD_Y = 24;

/**
 * The winning genome, drawn from its saved checkpoint. Only inputs that feed an
 * enabled connection are shown; columns follow each node's NEAT depth.
 */
export function NetworkGraph() {
  const [hover, setHover] = useState<number | null>(null);

  const layout = useMemo(() => {
    const nodes = network.nodes as Node[];
    const edges = network.edges as Edge[];
    const used = new Set(edges.flatMap((e) => [e.from, e.to]));
    const shown = nodes.filter((n) => n.type === "output" || used.has(n.id));
    const columns = new Map<number, Node[]>();
    for (const n of shown) {
      const col = columns.get(n.depth) ?? [];
      col.push(n);
      columns.set(n.depth, col);
    }
    const pos = new Map<number, { x: number; y: number }>();
    for (const [depth, col] of columns) {
      col.sort((a, b) => a.id - b.id);
      col.forEach((n, i) => {
        const y = PAD_Y + ((i + 0.5) / col.length) * (H - 2 * PAD_Y);
        pos.set(n.id, { x: PAD_X + depth * (W - 2 * PAD_X), y });
      });
    }
    const maxW = Math.max(...edges.map((e) => Math.abs(e.w)));
    return { shown, edges: edges.filter((e) => pos.has(e.from) && pos.has(e.to)), pos, maxW };
  }, []);

  const active = (e: Edge) => hover === null || e.from === hover || e.to === hover;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full"
      role="img"
      aria-label="The winning NEAT network: inputs on the left, hidden neurons in the middle, throttle, brake, steer and boost on the right"
    >
      <defs>
        <pattern id="dots" width="3" height="3" patternUnits="userSpaceOnUse">
          <rect width="1.5" height="1.5" fill="var(--primary)" />
        </pattern>
      </defs>
      {layout.edges.map((e, i) => {
        const a = layout.pos.get(e.from)!;
        const b = layout.pos.get(e.to)!;
        const mx = (a.x + b.x) / 2;
        return (
          <path
            key={i}
            d={`M${a.x},${a.y} C${mx},${a.y} ${mx},${b.y} ${b.x},${b.y}`}
            fill="none"
            stroke={e.w >= 0 ? "var(--primary)" : "var(--destructive)"}
            strokeWidth={0.6 + (2.6 * Math.abs(e.w)) / layout.maxW}
            strokeDasharray={e.w >= 0 ? undefined : "4 3"}
            opacity={active(e) ? 0.85 : 0.08}
          />
        );
      })}
      {layout.shown.map((n) => {
        const p = layout.pos.get(n.id)!;
        const side = n.type === "input" || n.type === "bias" ? "end" : "start";
        const dx = side === "end" ? -12 : 12;
        return (
          <g
            key={n.id}
            onMouseEnter={() => setHover(n.id)}
            onMouseLeave={() => setHover(null)}
            className="cursor-crosshair"
          >
            <rect
              x={p.x - 6}
              y={p.y - 6}
              width={12}
              height={12}
              fill={n.type === "hidden" ? "url(#dots)" : "var(--primary)"}
              stroke="var(--primary)"
            />
            {n.label && (
              <text
                x={p.x + dx}
                y={p.y + 4}
                textAnchor={side}
                fontSize={n.type === "output" ? 15 : 12}
                fill={n.type === "output" ? "var(--primary)" : "var(--muted-foreground)"}
              >
                {n.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
