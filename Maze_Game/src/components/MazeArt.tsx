import React, { useMemo } from "react";
import { cellCenter, generateMaze } from "../game/maze";
import { COLORS } from "./MazeGame";

const UNIT = 26;
const PAD = 4;

// A small maze with its route, for the intro and end screens.
export default function MazeArt() {
  const maze = useMemo(() => generateMaze(5, 5, 7), []);
  const at = (v: number) => PAD + v * UNIT;
  const size = maze.cols * UNIT + 2 * PAD;
  const start = cellCenter(maze.start);
  const goal = cellCenter(maze.goal);
  const route = maze.solution.map((c) => `${at(c.col + 0.5)},${at(c.row + 0.5)}`).join(" ");
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" style={{ display: "block", margin: "24px auto" }}>
      <rect x={PAD} y={PAD} width={maze.cols * UNIT} height={maze.rows * UNIT} fill={COLORS.floor} />
      <polyline points={route} fill="none" stroke="#B9C8FF" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="0.1 7" />
      <circle cx={at(goal.x)} cy={at(goal.y)} r={UNIT * 0.36} fill={COLORS.goalOuter} />
      <circle cx={at(goal.x)} cy={at(goal.y)} r={UNIT * 0.2} fill={COLORS.goalInner} />
      <g stroke={COLORS.wall} strokeWidth={3} strokeLinecap="round">
        {maze.segments.map((s, i) => (
          <line key={i} x1={at(s.x1)} y1={at(s.y1)} x2={at(s.x2)} y2={at(s.y2)} />
        ))}
      </g>
      <circle cx={at(start.x)} cy={at(start.y)} r={UNIT * 0.28} fill={COLORS.ball} stroke={COLORS.ballEdge} strokeWidth={1.5} />
    </svg>
  );
}
