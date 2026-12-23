// The button "Improve my FPS" in the settings, and what holds the frame rate back while you play.

// Milliseconds of one frame: all of it, the part the game's own code took, the part it waited for the graphics card.
// The rest goes to Windows, the mouse, the network and other programs.
export function slowCause({ ms, js, wait }) {
  if (wait > ms * 0.35) return 'card';
  return js > ms * 0.6 ? 'game' : 'other';
}

// Tries one cheaper picture after the other until the target is reached. One that brings nothing is not kept:
// a lower resolution does not help when the card is not what is slow.
export async function findFastest(steps, measure, target) {
  let best = 0, fps = await measure(steps[0]);
  const before = fps;
  for (let i = 1; i < steps.length && fps < target; i++) {
    const now = await measure(steps[i]);
    if (now > fps * 1.05) { fps = now; best = i; }
  }
  return { best, before, fps };
}
