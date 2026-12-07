import React from "react";

// Intro illustration: a dartboard with two darts.
export default function DartboardArt() {
  return (
    <svg viewBox="0 0 240 200" width="100%" style={{ maxWidth: 280 }} role="img" aria-hidden="true">
      <ellipse cx="128" cy="186" rx="70" ry="8" fill="#ECEFF1" />
      <circle cx="128" cy="96" r="78" fill="#F9907B" />
      <circle cx="128" cy="96" r="58" fill="#FFFFFF" />
      <circle cx="128" cy="96" r="38" fill="#F9907B" />
      <circle cx="128" cy="96" r="18" fill="#C75E5A" />
      <g transform="rotate(-24 132 92)">
        <line x1="132" y1="92" x2="212" y2="92" stroke="#37474F" strokeWidth="5" strokeLinecap="round" />
        <path d="M132 92 L146 86 L146 98 Z" fill="#37474F" />
        <path d="M196 92 L218 80 L208 92 L218 104 Z" fill="#7599FF" />
      </g>
      <g transform="rotate(32 92 128)">
        <line x1="92" y1="128" x2="164" y2="128" stroke="#37474F" strokeWidth="5" strokeLinecap="round" />
        <path d="M92 128 L106 122 L106 134 Z" fill="#37474F" />
        <path d="M150 128 L172 116 L162 128 L172 140 Z" fill="#7599FF" />
      </g>
    </svg>
  );
}
