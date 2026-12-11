import React from "react";
import { Hand, Position } from "../game/settings";

// A figure in each position, with the arm holding the phone highlighted. Drawn
// for the left hand as a mirror image, so the arm is on the same side of the
// screen as the participant's hand, and flipped for the right hand.

const BODY = "#C9D3EE";
const ARM = "#7599FF";
const PHONE = "#3F4A63";
const SCREEN = "#DCE4FF";
const MOTION = "#4E73E8";
const CHAIR = "#DDE3F5";
const ARROW = "url(#tremor-arrow)";

const Line = ({ d, color, width }: { d: number[]; color: string; width: number }) => (
  <line x1={d[0]} y1={d[1]} x2={d[2]} y2={d[3]} stroke={color} strokeWidth={width} strokeLinecap="round" />
);
const Arm = ({ points }: { points: string }) => (
  <polyline points={points} fill="none" stroke={ARM} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" />
);
const Head = ({ x, y }: { x: number; y: number }) => <circle cx={x} cy={y} r={13} fill={BODY} />;
const HandDot = ({ x, y }: { x: number; y: number }) => <circle cx={x} cy={y} r={6} fill={ARM} />;
const PhoneFlat = ({ x, y }: { x: number; y: number }) => <rect x={x - 12} y={y - 5} width={24} height={7} rx={2} fill={PHONE} />;
const PhoneUp = ({ x, y }: { x: number; y: number }) => (
  <g>
    <rect x={x - 8} y={y - 12} width={16} height={24} rx={3} fill={PHONE} />
    <rect x={x - 5} y={y - 8} width={10} height={15} rx={1} fill={SCREEN} />
  </g>
);

const SideStanding = () => (
  <g>
    <Line d={[84, 100, 84, 148]} color={BODY} width={13} />
    <Line d={[84, 148, 98, 148]} color={BODY} width={8} />
    <Line d={[84, 100, 86, 54]} color={BODY} width={16} />
    <Head x={90} y={36} />
  </g>
);

const Front = () => (
  <g>
    <rect x={82} y={54} width={36} height={56} rx={12} fill={BODY} />
    <Head x={100} y={36} />
    <Line d={[91, 108, 89, 148]} color={BODY} width={12} />
    <Line d={[109, 108, 111, 148]} color={BODY} width={12} />
    <Line d={[116, 62, 124, 100]} color={BODY} width={10} />
  </g>
);

const FIGURES: Record<Position, React.ReactNode> = {
  in_lap: (
    <g>
      <Line d={[50, 104, 112, 104]} color={CHAIR} width={6} />
      <Line d={[52, 104, 52, 148]} color={CHAIR} width={5} />
      <Line d={[108, 104, 108, 148]} color={CHAIR} width={5} />
      <Line d={[50, 104, 50, 52]} color={CHAIR} width={5} />
      <Line d={[70, 96, 74, 54]} color={BODY} width={16} />
      <Head x={78} y={36} />
      <Line d={[72, 96, 124, 96]} color={BODY} width={13} />
      <Line d={[124, 96, 128, 146]} color={BODY} width={12} />
      <Line d={[128, 146, 142, 146]} color={BODY} width={8} />
      <Arm points="76,60 84,84 108,88" />
      <PhoneFlat x={112} y={86} />
      <HandDot x={108} y={88} />
    </g>
  ),
  at_shoulder: (
    <g>
      <SideStanding />
      <Line d={[88, 60, 146, 60]} color={ARM} width={10} />
      <PhoneFlat x={150} y={57} />
      <HandDot x={146} y={60} />
    </g>
  ),
  elbow_bent: (
    <g>
      <Front />
      <Arm points="84,60 44,60 82,80" />
      <PhoneUp x={90} y={78} />
      <HandDot x={82} y={80} />
    </g>
  ),
  touch_nose: (
    <g>
      <SideStanding />
      <g opacity={0.3}>
        <Line d={[88, 60, 146, 60]} color={ARM} width={10} />
        <HandDot x={146} y={60} />
      </g>
      <Arm points="88,60 124,72 106,40" />
      <PhoneUp x={112} y={34} />
      <HandDot x={106} y={40} />
      <path d="M144 48 Q 144 22 124 24" fill="none" stroke={MOTION} strokeWidth={3} markerStart={ARROW} markerEnd={ARROW} />
    </g>
  ),
  queen_wave: (
    <g>
      <Front />
      <Arm points="84,62 62,94 58,58" />
      <PhoneUp x={58} y={42} />
      <HandDot x={58} y={56} />
      <path d="M42 62 A 16 6 0 0 0 74 62" fill="none" stroke={MOTION} strokeWidth={3} markerStart={ARROW} markerEnd={ARROW} />
    </g>
  ),
};

export default function PositionArt({ position, hand, label }: { position: Position; hand: Hand; label: string }) {
  return (
    <svg className="tremor-position-art" viewBox="0 0 200 160" role="img" aria-label={label} data-position={position}>
      <defs>
        <marker id="tremor-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill={MOTION} />
        </marker>
      </defs>
      <ellipse cx="100" cy="88" rx="92" ry="72" fill="#EEF2FF" />
      <g transform={hand === "right" ? "translate(200 0) scale(-1 1)" : undefined}>{FIGURES[position]}</g>
    </svg>
  );
}
