import React from "react";

// A phone held in a hand, with shake lines, for the intro and end screens.
export default function TremorArt() {
  return (
    <svg width="150" height="150" viewBox="0 0 150 150" aria-hidden="true">
      <circle cx="75" cy="75" r="72" fill="#EEF2FF" />
      <rect x="54" y="28" width="42" height="74" rx="7" fill="#3F4A63" />
      <rect x="58" y="35" width="34" height="58" rx="3" fill="#DCE4FF" />
      <path d="M48 76 q-6 0 -6 10 v22 q0 14 16 18 h30 q14 -2 14 -18 v-16" fill="#F2C9A8" stroke="#D9A37E" strokeWidth="2" />
      <path d="M48 76 q10 -2 12 8 v10" fill="none" stroke="#D9A37E" strokeWidth="2" />
      <g stroke="#7599FF" strokeWidth="4" strokeLinecap="round" fill="none">
        <path d="M36 40 q-6 8 0 16" />
        <path d="M26 34 q-10 14 0 28" />
        <path d="M114 40 q6 8 0 16" />
        <path d="M124 34 q10 14 0 28" />
      </g>
    </svg>
  );
}
