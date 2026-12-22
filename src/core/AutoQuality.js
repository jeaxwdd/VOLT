// Keeps slow graphics cards smooth.
//
// GpuQueue: WebGL accepts frames faster than a slow card can draw them. Hundreds pile up,
// the FPS counter looks great, and then everything freezes for up to seconds. So every frame
// also copies one pixel into a small buffer, and before frame N starts we read the buffer of
// frame N-2: that blocks until the card has finished it, so at most two frames ever queue.
// Blocking is on purpose: polling a fence leaves gaps in which Chromium delivers the next
// frame ~18 ms late (900 FPS became 105).
const QUEUED = 2;
const WAITED_MS = 0.5; // shorter than this is just the cost of asking

export class GpuQueue {
  constructor(gl) {
    this.gl = gl;
    this.pixel = new Uint8Array(4);
    this.reset();
  }

  // Also after the context was lost: everything on the card is gone
  reset() {
    this.slots = Array.from({ length: QUEUED }, () => ({ buffer: null, sync: null }));
    this.n = 0;
  }

  // Before drawing. Returns true when the card was still busy.
  wait() {
    const { gl } = this, slot = this.slots[this.n % QUEUED];
    if (!slot.sync) return false;
    const done = gl.getSyncParameter(slot.sync, gl.SYNC_STATUS) === gl.SIGNALED;
    gl.deleteSync(slot.sync);
    slot.sync = null;
    if (done) return false;
    const start = performance.now();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, slot.buffer);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.pixel);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    return performance.now() - start > WAITED_MS;
  }

  // Right after drawing to the screen
  push() {
    const { gl } = this, slot = this.slots[this.n++ % QUEUED];
    if (gl.isContextLost()) return;
    const fresh = !slot.buffer;
    slot.buffer ??= gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, slot.buffer);
    if (fresh) gl.bufferData(gl.PIXEL_PACK_BUFFER, 4, gl.STREAM_COPY);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    slot.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
  }
}

// Name of a faster card in this PC when the game got the slow one in the processor
export function betterCard(used, cards) {
  if (!/intel(?!.*\barc\b)|radeon(\(tm\))? (vega \d+ )?graphics/i.test(used)) return undefined;
  return cards.find(c => /nvidia|geforce|radeon (rx|pro)|\barc\b/i.test(c));
}

// Each level: share of the chosen render scale, and whether arenas use cheap lighting
export const LEVELS = [
  { scale: 1, simple: false },
  { scale: 0.85, simple: true },
  { scale: 0.7, simple: true },
  { scale: 0.55, simple: true },
  { scale: 0.45, simple: true }
];

// Fed twice a second. Lowers the level only when the graphics card is what holds the frame
// rate back: a lower resolution does nothing for a slow processor.
export class AutoQuality {
  constructor() {
    this.level = 0;
    this.bad = 0;
    this.good = 0;
    this.best = 0;        // never go back above this level: it was tried and was too slow
    this.sinceRaise = Infinity;
  }

  // waited: share of frames that had to wait for the card. Returns true when the level changed.
  sample(fps, target, waited) {
    this.sinceRaise++;
    const slow = fps < target * 0.9 && waited > 0.3;
    const easy = fps > target * 1.6 || (fps >= target * 0.95 && waited < 0.05);
    this.bad = slow ? this.bad + 1 : 0;
    this.good = easy ? this.good + 1 : 0;
    if (this.bad >= 3 && this.level < LEVELS.length - 1) {
      if (this.sinceRaise < 20) this.best = this.level + 1;
      this.level++;
      this.bad = 0;
      return true;
    }
    if (this.good >= 20 && this.level > this.best) {
      this.level--;
      this.good = 0;
      this.sinceRaise = 0;
      return true;
    }
    return false;
  }
}
