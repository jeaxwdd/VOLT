// Recoil: where the view and the bullets go while you shoot. No three.js in here, so the
// test can run it.
//
// Every shot adds the next step of the gun's own pattern (`recoil` in WeaponDefinitions).
// Pulling the mouse against it uses that recoil up. So when you stop, only what you did not
// counter settles back, and the crosshair stays where you held it instead of dropping below.
const DEG = Math.PI / 180;

// Degrees [left, up] the whole pattern has moved after n bullets
export function patternAt({ climb, ramp, side }, n) {
  const up = climb * (1 - Math.exp(-n / ramp));
  // `side` has one value every 3 bullets; a longer spray walks it back and forth
  const last = side.length - 1;
  let k = n / 3;
  if (last && k > last) { k = (k - last) % (2 * last - 2 || 1); k = k < last - 1 ? last - k : k - last + 2; }
  const i = Math.min(last, Math.floor(k)), f = k - i, s = f * f * (3 - 2 * f);
  return [side[i] + ((side[i + 1] ?? side[i]) - side[i]) * s, up];
}

export class Recoil {
  constructor() { this.reset(); }

  reset() {
    this.heat = 0;                     // bullets in the current spray; cools down when you stop
    this.kickPitch = this.kickYaw = 0; // where the recoil wants the view
    this.pitch = this.yaw = 0;         // where it is right now: eases towards the kick
    this.spreadPitch = this.spreadYaw = 0; // only the bullets (Valorant style)
    this.roll = this.rollSpeed = 0;    // every shot tips the view a little: felt, but never in the way of aiming
  }

  // scale: radians per pattern degree
  shoot(def, style, scale) {
    const r = def.recoil, n = this.heat;
    const [x0, y0] = patternAt(r, n), [x1, y1] = patternAt(r, n + 1);
    this.heat = n + 1;
    const view = style === 'valorant' ? 0.35 : 1; // how much of it moves the crosshair
    const up = (y1 - y0) * scale, left = style === 'classic' ? 0 : (x1 - x0) * scale;
    this.kickPitch += up * view;
    this.kickYaw += left * view;
    this.rollSpeed += (n % 2 ? 1 : -1) * Math.min(2.2, 0.7 + r.climb / r.ramp * 0.35) * scale * 9;
    if (style === 'valorant' && this.heat > 1) { // the first two bullets stay on the crosshair
      this.spreadPitch += up * (1 - view);
      this.spreadYaw += left * (1 - view);
    }
  }

  // Mouse movement in radians. Returns what is left for the camera itself.
  absorb(yaw, pitch) {
    const take = (move, now, kick) => {
      if (move * this[now] >= 0) return move;
      const used = Math.sign(move) * Math.min(Math.abs(move), Math.abs(this[now]));
      this[now] += used;
      const k = this[kick] + used;
      this[kick] = k * this[kick] > 0 ? k : 0;
      return move - used;
    };
    return [take(yaw, 'yaw', 'kickYaw'), take(pitch, 'pitch', 'kickPitch')];
  }

  update(delta, sinceShot, def) {
    const gap = 60 / def.fireRate;
    // Automatic: hold the pattern between two bullets. Single shots settle almost at once.
    if (sinceShot > (def.automatic ? gap * 1.2 : 0.05)) {
      const decay = Math.exp(-delta * def.recoilRecovery);
      this.kickPitch *= decay; this.kickYaw *= decay;
      this.spreadPitch *= decay; this.spreadYaw *= decay;
      this.heat = Math.max(0, this.heat - delta * (def.automatic ? 22 : 4.5));
    }
    const h = Math.min(delta, 0.03);
    this.rollSpeed += (-520 * this.roll - 34 * this.rollSpeed) * h; this.roll += this.rollSpeed * h;
    const ease = 1 - Math.exp(-delta * 46); // a fast shove instead of a jump cut
    this.pitch += (this.kickPitch - this.pitch) * ease;
    this.yaw += (this.kickYaw - this.yaw) * ease;
  }

  // Random part of a bullet's direction, radians. The first bullet is always exact.
  cone(def, style, scale) {
    return def.recoil.bloom * Math.min(1, Math.max(0, this.heat - 1) / 7) * (style === 'valorant' ? 1.4 : 1) * scale;
  }
}

