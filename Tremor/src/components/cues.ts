// Tones (and vibration where supported) mark the countdown and the start and
// end of each recording, since the participant may not see the screen.

let context: AudioContext | null = null;

// Call from a tap: browsers only allow sound after one.
export function unlockAudio() {
  try {
    const session = (navigator as any).audioSession;
    // Lets the tones play when an iPhone's silent switch is on.
    if (session) session.type = "playback";
    const Context = window.AudioContext ?? (window as any).webkitAudioContext;
    if (!Context) return;
    context = context ?? new Context();
    if (context.state === "suspended") context.resume();
  } catch (e) {
    context = null;
  }
}

function tone(hz: number, ms: number, delayMs = 0) {
  if (!context) return;
  const start = context.currentTime + delayMs / 1000;
  const end = start + ms / 1000;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.frequency.value = hz;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.4, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(start);
  oscillator.stop(end + 0.02);
}

function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch (e) {
    // Not supported.
  }
}

export const cues = {
  tick: () => tone(660, 80),
  start: () => {
    tone(880, 350);
    vibrate(200);
  },
  end: () => {
    tone(880, 150);
    tone(1175, 300, 200);
    vibrate([150, 100, 250]);
  },
};
