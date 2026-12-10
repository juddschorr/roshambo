/** Geometry for the circular K_n graph (REQ-GRAPH-002, REQ-GRAPH-007). Pure, computed at build time. */
import type { Game } from './validate.ts';

export const RADIUS = 200;

export interface NodeLayout {
  index: number;
  x: number;
  y: number;
  /** Angle in degrees, 0 = top, clockwise. */
  angle: number;
  label: { x: number; y: number; anchor: 'start' | 'middle' | 'end'; rotate: number };
}

export interface ArcLayout {
  winner: number;
  loser: number;
  verb: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Arrowhead polygon points at the loser end. */
  arrow: string;
  mid: { x: number; y: number };
}

export interface GraphDisplay {
  nodeRadius: number;
  fontSize: number;
  /** Draw verb labels on highlighted arcs (otherwise verbs are shown only in the rule list). */
  verbsOnArcs: boolean;
  /** Rotate node name labels radially to avoid collisions. */
  radialLabels: boolean;
  /** Hide the graph below this Tailwind breakpoint (null = always shown). */
  hideBelow: null | 'sm' | 'lg';
}

/** Crowding thresholds, chosen so labels and arrows stay legible. */
export function graphDisplay(n: number): GraphDisplay {
  if (n <= 5) return { nodeRadius: 30, fontSize: 18, verbsOnArcs: true, radialLabels: false, hideBelow: null };
  if (n <= 9) return { nodeRadius: 22, fontSize: 15, verbsOnArcs: true, radialLabels: false, hideBelow: null };
  if (n <= 15) return { nodeRadius: 15, fontSize: 12, verbsOnArcs: false, radialLabels: true, hideBelow: 'sm' };
  return { nodeRadius: 11, fontSize: 10, verbsOnArcs: false, radialLabels: true, hideBelow: 'lg' };
}

const round = (v: number) => Math.round(v * 100) / 100;

export function layoutGraph(game: Game): { nodes: NodeLayout[]; arcs: ArcLayout[]; display: GraphDisplay } {
  const display = graphDisplay(game.n);
  const r = display.nodeRadius;
  const nodes: NodeLayout[] = game.objects.map(({ index }) => {
    const angle = (360 * index) / game.n;
    const rad = (angle * Math.PI) / 180;
    const sin = Math.sin(rad);
    const cos = Math.cos(rad);
    const x = round(RADIUS * sin);
    const y = round(-RADIUS * cos);
    const lr = RADIUS + r + 8;
    let label: NodeLayout['label'];
    if (display.radialLabels) {
      // Text runs outward along the radius; flip on the left half so it reads left-to-right.
      const left = angle > 180;
      label = {
        x: round(lr * sin),
        y: round(-lr * cos),
        anchor: left ? 'end' : 'start',
        rotate: round(left ? angle + 90 : angle - 90),
      };
    } else {
      const anchor = Math.abs(sin) < 0.2 ? 'middle' : sin > 0 ? 'start' : 'end';
      const dy = cos > 0.8 ? -4 : cos < -0.8 ? display.fontSize : display.fontSize / 3;
      label = { x: round(lr * sin), y: round(-lr * cos + dy), anchor, rotate: 0 };
    }
    return { index, x, y, angle, label };
  });

  const arcs: ArcLayout[] = game.rules.map(({ winner, loser, verb }) => {
    const a = nodes[winner]!;
    const b = nodes[loser]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const ux = dx / len;
    const uy = dy / len;
    const gap = r + 3;
    const x1 = a.x + ux * gap;
    const y1 = a.y + uy * gap;
    const x2 = b.x - ux * gap;
    const y2 = b.y - uy * gap;
    const head = Math.max(8, r * 0.45);
    const half = head * 0.5;
    const bx = x2 - ux * head;
    const by = y2 - uy * head;
    const arrow = [
      [x2, y2],
      [bx - uy * half, by + ux * half],
      [bx + uy * half, by - ux * half],
    ]
      .map(([px, py]) => `${round(px!)},${round(py!)}`)
      .join(' ');
    return {
      winner,
      loser,
      verb,
      x1: round(x1),
      y1: round(y1),
      x2: round(bx),
      y2: round(by),
      arrow,
      mid: { x: round((a.x + b.x) / 2), y: round((a.y + b.y) / 2) },
    };
  });

  return { nodes, arcs, display };
}

/** Escape JSON for safe embedding inside a <script type="application/json"> element. */
export function jsonForScript(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}
