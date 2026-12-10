import { Maze } from "./maze";
import { Vec } from "./physics";

export interface Layout {
  // Cell size in px, and the maze's top-left corner.
  cell: number;
  left: number;
  top: number;
}

// Room left under the maze for the counter.
const BOTTOM_PX = 64;

export function mazeLayout(width: number, height: number, maze: Pick<Maze, "cols" | "rows">): Layout {
  const margin = Math.max(12, Math.min(width, height) * 0.04);
  const cell = Math.max(4, Math.min((width - 2 * margin) / maze.cols, (height - margin - BOTTOM_PX) / maze.rows));
  return {
    cell,
    left: (width - cell * maze.cols) / 2,
    top: margin + Math.max(0, (height - margin - BOTTOM_PX - cell * maze.rows) / 2),
  };
}

export const toScreen = (L: Layout, p: Vec): Vec => ({ x: L.left + p.x * L.cell, y: L.top + p.y * L.cell });
export const toCells = (L: Layout, p: Vec): Vec => ({ x: (p.x - L.left) / L.cell, y: (p.y - L.top) / L.cell });
