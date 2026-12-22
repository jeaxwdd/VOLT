// The casino: play money only. Nothing in here can be bought with or turned into real money.
// Rules, odds, things to buy and the building. Used by the room (server) and by the game.
import { box } from './maps.mjs';

export const START_COINS = 5000, CHIPS = [10, 50, 100, 500, 1000, 5000], MAX_BET = 50000, HELP = { below: 100, coins: 300, every: 120000 };
// What playing the rest of the game earns
export const PAY = { kill: 15, win: 150, match: 30, checkpoint: 2, jump: { easy: 0.7, normal: 1, hard: 1.5 }, aim: 150, podium: [400, 200, 100], record: 300, better: 100 }; // podium: a race on a course; record: taken from somebody else

// ---------- cards: 0-51, 0-12 = ace to king of spades, then hearts, diamonds, clubs ----------
export const rank = (c) => c % 13, suit = (c) => Math.floor(c / 13);
export const shoe = (random = Math.random) => { // six decks, shuffled
  const s = Array.from({ length: 312 }, (_, i) => i % 52);
  for (let i = s.length - 1; i > 0; i--) { const k = Math.floor(random() * (i + 1)); [s[i], s[k]] = [s[k], s[i]]; }
  return s;
};
export function handValue(cards) { // blackjack
  let sum = 0, aces = 0;
  for (const c of cards) { const r = rank(c); sum += Math.min(10, r + 1); if (!r) aces++; }
  const soft = aces > 0 && sum <= 11;
  return { sum: soft ? sum + 10 : sum, soft };
}
export const isNatural = (cards) => cards.length === 2 && handValue(cards).sum === 21;
const bacc = (cards) => cards.reduce((s, c) => s + (rank(c) < 9 ? rank(c) + 1 : 0), 0) % 10;
export const baccValue = bacc;
function baccarat(random) {
  const s = shoe(random), p = [s.pop(), s.pop()], b = [s.pop(), s.pop()];
  if (bacc(p) < 8 && bacc(b) < 8) {
    let third = null;
    if (bacc(p) <= 5) p.push(third = s.pop());
    const v = bacc(b), t = third === null ? null : rank(third) < 9 ? rank(third) + 1 : 0;
    const draws = t === null ? v <= 5 : v <= 2 || (v === 3 && t !== 8) || (v === 4 && t >= 2 && t <= 7) || (v === 5 && t >= 4 && t <= 7) || (v === 6 && (t === 6 || t === 7));
    if (draws) b.push(s.pop());
  }
  return { p, b };
}

// ---------- games where everybody bets on the same result ----------
// draw() makes the result, pay(key, result) says how many times the bet comes back
export const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const POCKETS = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26]; // European wheel
const OUTSIDE = {
  red: (n) => REDS.has(n), black: (n) => n > 0 && !REDS.has(n), odd: (n) => n % 2 === 1, even: (n) => n > 0 && n % 2 === 0, low: (n) => n > 0 && n < 19, high: (n) => n > 18
};
const THIRDS = { d1: (n) => n > 0 && n < 13, d2: (n) => n > 12 && n < 25, d3: (n) => n > 24, c1: (n) => n > 0 && n % 3 === 1, c2: (n) => n > 0 && n % 3 === 2, c3: (n) => n > 0 && n % 3 === 0 };
// Lucky wheel: 50 fields, every bet returns 96 %
export const FIELDS = [48, 2, 4, 2, 8, 2, 4, 2, 12, 2, 4, 2, 24, 2, 4, 2, 8, 2, 4, 2, 12, 2, 4, 2, 8, 0, 2, 4, 2, 8, 2, 4, 2, 12, 2, 4, 2, 24, 2, 4, 2, 8, 2, 4, 2, 12, 2, 4, 2, 8];
export const HORSES = [
  { name: 'Thunder', p: 0.3, pay: 3.25 }, { name: 'Midnight', p: 0.22, pay: 4.45 }, { name: 'Sultan', p: 0.17, pay: 5.75 },
  { name: 'Copper', p: 0.13, pay: 7.5 }, { name: 'Whisper', p: 0.11, pay: 8.9 }, { name: 'Old Boots', p: 0.07, pay: 14 }
];
// Where a horse is (0-1) at time k (0-1). The winner arrives first, the rest close behind
export function horseAt(out, i, k) {
  const place = out.order.indexOf(i), w = out.seed + i * 2.7, end = 1 - place * 0.035 - (place ? 0.012 : 0);
  return Math.max(0, end * k + (Math.sin(k * 5 + w) - Math.sin(w) * (1 - k) - Math.sin(5 + w) * k) * 0.045 * Math.sin(Math.PI * k));
}
const DICE = { under: [(s) => s < 7, 2.35], seven: [(s) => s === 7, 5.9], over: [(s) => s > 7, 2.35], double: [(s, a, b) => a === b, 5.9], two: [(s) => s === 2, 35], twelve: [(s) => s === 12, 35] };

export const ROUNDS = {
  roulette: {
    name: 'Roulette', open: 18000, play: 7000, show: 5000,
    ok: (k) => Object.hasOwn(OUTSIDE, k) || Object.hasOwn(THIRDS, k) || /^n(\d|[12]\d|3[0-6])$/.test(k),
    draw: (r) => Math.floor(r() * 37),
    pay: (k, n) => (Object.hasOwn(OUTSIDE, k) ? (OUTSIDE[k](n) ? 2 : 0) : Object.hasOwn(THIRDS, k) ? (THIRDS[k](n) ? 3 : 0) : +k.slice(1) === n ? 36 : 0)
  },
  wheel: { name: 'Lucky Wheel', open: 14000, play: 7000, show: 4000, ok: (k) => /^x(2|4|8|12|24|48)$/.test(k), draw: (r) => Math.floor(r() * 50), pay: (k, n) => (FIELDS[n] === +k.slice(1) ? FIELDS[n] : 0) },
  horses: {
    name: 'Horse Race', open: 18000, play: 11000, show: 5000, ok: (k) => /^h[0-5]$/.test(k),
    draw: (r) => {
      const left = HORSES.map((h, i) => [i, h.p]), order = [];
      while (left.length) { let x = r() * left.reduce((s, h) => s + h[1], 0), k = 0; while (k < left.length - 1 && (x -= left[k][1]) > 0) k++; order.push(left.splice(k, 1)[0][0]); }
      return { order, seed: Math.round(r() * 600) / 100 };
    },
    pay: (k, o) => (o.order[0] === +k[1] ? HORSES[k[1]].pay : 0)
  },
  dice: { name: 'Dice', open: 12000, play: 2800, show: 3500, ok: (k) => Object.hasOwn(DICE, k), draw: (r) => [1 + Math.floor(r() * 6), 1 + Math.floor(r() * 6)], pay: (k, [a, b]) => (DICE[k][0](a + b, a, b) ? DICE[k][1] : 0) },
  baccarat: {
    name: 'Baccarat', open: 14000, play: 4500, show: 5000, ok: (k) => ['player', 'banker', 'tie'].includes(k), draw: baccarat,
    pay: (k, o) => { const d = bacc(o.p) - bacc(o.b); return k === 'tie' ? (d ? 0 : 10) : !d ? 1 : k === 'player' ? (d > 0 ? 2 : 0) : d < 0 ? 1.95 : 0; }
  }
};
export const DICE_PAY = Object.fromEntries(Object.entries(DICE).map(([k, v]) => [k, v[1]]));

// ---------- slot machines ----------
export const SYMBOLS = ['🍒', '🍋', '🔔', '⭐', '💎', '7'];
export const STRIP = [0, 1, 2, 0, 3, 1, 5, 0, 2, 1, 4, 3]; // what is painted on a reel
const WEIGHT = [30, 26, 18, 13, 8, 5], TRIPLE = [5, 8, 16, 35, 100, 300];
export const SLOT_PAYS = TRIPLE;
// Four spins in ten pay something: three of a kind, two cherries, or the bet back for two lemons
export function spinSlots(random = Math.random) {
  const one = () => { let x = random() * 100, i = 0; while ((x -= WEIGHT[i]) >= 0 && i < 5) i++; return i; };
  const s = [one(), one(), one()], two = (k) => s.filter(v => v === k).length === 2;
  return { s, pay: s[0] === s[1] && s[1] === s[2] ? TRIPLE[s[0]] : two(0) ? 1.5 : two(1) ? 1 : 0 };
}
export const SLOT_MS = 2900;

// ---------- crash, plinko, mines ----------
// Getting out at x is worth 99% of the bet for every x: no moment to leave is better than another.
// It never flies past 100, or one lucky round would make every other game pointless
export const crashPoint = (random = Math.random) => Math.min(100, Math.max(1, Math.floor(99 / (1 - random())) / 100));
export const crashAt = (ms) => Math.floor(Math.exp(ms * 0.00011) * 100) / 100;
export const crashTime = (x) => Math.log(x) / 0.00011;
export const PLINKO = [26, 9, 4, 2, 1.1, 0.6, 0.3, 0.6, 1.1, 2, 4, 9, 26], PLINKO_STEP = 190;
export const MINES = [3, 5, 10];
export const minesPay = (mines, open) => { let m = 0.98; for (let i = 0; i < open; i++) m *= (25 - i) / (25 - mines - i); return Math.floor(m * 100) / 100; };

// ---------- things to buy ----------
export const RARITY = [{ name: 'Common', color: '#8fa3bf' }, { name: 'Rare', color: '#4b8bff' }, { name: 'Epic', color: '#b05cff' }, { name: 'Legendary', color: '#f5b93a' }];
export const SLOTS = { hat: 'Hats', face: 'Faces', outfit: 'Clothes', back: 'Back', skin: 'Weapon skins', knife: 'Knife skins', glove: 'Gloves', trail: 'Bullet trails' };
const item = (slot, r, name, price, extra) => ({ slot, r, name, price, ...extra });
export const ITEMS = {
  cap: item('hat', 0, 'Baseball Cap', 400), beanie: item('hat', 0, 'Beanie', 400), party: item('hat', 0, 'Party Hat', 600), headset: item('hat', 0, 'Headset', 700),
  cowboy: item('hat', 1, 'Cowboy Hat', 1500), chef: item('hat', 1, 'Chef Hat', 1500), santa: item('hat', 1, 'Santa Hat', 1800), straw: item('hat', 1, 'Straw Hat', 1400),
  tophat: item('hat', 2, 'Top Hat', 4000), viking: item('hat', 2, 'Viking Helmet', 4500), wizard: item('hat', 2, 'Wizard Hat', 4500), propeller: item('hat', 2, 'Propeller Cap', 5000),
  horns: item('hat', 3, 'Demon Horns', 12000), halo: item('hat', 3, 'Halo', 15000), crown: item('hat', 3, 'Royal Crown', 25000), diamond: item('hat', 3, 'Diamond Crown', 50000),
  forest: item('skin', 0, 'Forest Camo', 600, { c: '#6d7f4a' }), desert: item('skin', 0, 'Desert Camo', 600, { c: '#c2a477' }), arctic: item('skin', 0, 'Arctic Camo', 700, { c: '#d5dde6' }), hazard: item('skin', 0, 'Hazard', 900, { c: '#e0b020' }),
  carbon: item('skin', 1, 'Carbon Fiber', 1800, { c: '#3a3e46' }), digital: item('skin', 1, 'Digital Blue', 1800, { c: '#3a6fc4' }), zebra: item('skin', 1, 'Zebra', 2000, { c: '#c9c9c9' }), tiger: item('skin', 1, 'Tiger', 2200, { c: '#e08a2c' }),
  blossom: item('skin', 2, 'Cherry Blossom', 5000, { c: '#f0a3bd' }), frost: item('skin', 2, 'Frostbite', 5500, { c: '#8fd8f5' }), neon: item('skin', 2, 'Neon Grid', 6000, { c: '#37e6c8' }), scale: item('skin', 2, 'Dragon Scale', 6500, { c: '#2f9e5a' }),
  lava: item('skin', 3, 'Molten Core', 15000, { c: '#ff6a2a' }), galaxy: item('skin', 3, 'Galaxy', 18000, { c: '#7a5cff' }), chrome: item('skin', 3, 'Mirror Chrome', 20000, { c: '#dfe6ee' }), gold: item('skin', 3, 'Solid Gold', 40000, { c: '#f2c14a' }),
  white: item('glove', 0, 'White Gloves', 300, { c: '#e6e6e6' }), red: item('glove', 0, 'Red Gloves', 300, { c: '#b8352f' }), olive: item('glove', 0, 'Field Gloves', 300, { c: '#69744a' }), blue: item('glove', 1, 'Racing Gloves', 1200, { c: '#2c66c9' }),
  pink: item('glove', 1, 'Bubblegum Gloves', 1200, { c: '#f28bb8' }), violet: item('glove', 2, 'Royal Gloves', 3500, { c: '#6a35b8' }), mint: item('glove', 2, 'Mint Gloves', 3500, { c: '#59d6b0' }), golden: item('glove', 3, 'Golden Gloves', 12000, { c: '#e8b53a' }),
  tred: item('trail', 0, 'Red Trail', 500, { c: '#ff4a3d' }), tgreen: item('trail', 0, 'Green Trail', 500, { c: '#4dff7a' }), tblue: item('trail', 0, 'Blue Trail', 500, { c: '#4aa8ff' }), twhite: item('trail', 1, 'Ghost Trail', 1500, { c: '#ffffff' }),
  tpink: item('trail', 1, 'Pink Trail', 1500, { c: '#ff6ad5' }), tviolet: item('trail', 2, 'Plasma Trail', 4000, { c: '#9b5cff' }), tgold: item('trail', 3, 'Golden Trail', 10000, { c: '#ffc83d' }), rainbow: item('trail', 3, 'Rainbow Trail', 16000, { c: 'rainbow' }),
  bucket: item('hat', 0, 'Bucket Hat', 450), bandana: item('hat', 0, 'Bandana', 350), cone: item('hat', 0, 'Traffic Cone', 800), sweat: item('hat', 0, 'Headband', 300),
  beret: item('hat', 1, 'Red Beret', 1300), fez: item('hat', 1, 'Fez', 1400), miner: item('hat', 1, 'Miner Helmet', 1900), cat: item('hat', 1, 'Cat Ears', 2000),
  bunny: item('hat', 1, 'Bunny Ears', 2200), sombrero: item('hat', 1, 'Sombrero', 2400), piratehat: item('hat', 2, 'Pirate Hat', 4800), police: item('hat', 2, 'Police Cap', 4200),
  knighthelm: item('hat', 2, 'Knight Helmet', 6000), mohawk: item('hat', 2, 'Neon Mohawk', 5500), pumpkin: item('hat', 2, 'Pumpkin Head', 6500), samuraihelm: item('hat', 3, 'Samurai Helmet', 16000),
  flame: item('hat', 3, 'Burning Head', 22000), astrohelm: item('hat', 3, 'Space Helmet', 18000), pharaoh: item('hat', 3, 'Pharaoh', 30000),
  hoodie: item('outfit', 0, 'Grey Hoodie', 800), track: item('outfit', 0, 'Red Tracksuit', 900), jersey: item('outfit', 0, 'Football Kit', 900), denim: item('outfit', 0, 'Denim Jacket', 1000),
  hawaii: item('outfit', 1, 'Hawaiian Shirt', 2200), suit: item('outfit', 1, 'Black Suit', 3000), police_o: item('outfit', 1, 'Police Uniform', 2800), doctor: item('outfit', 1, 'Doctor Coat', 2500),
  pirate: item('outfit', 2, 'Pirate Coat', 6000), ninja: item('outfit', 2, 'Ninja Suit', 7000), santasuit: item('outfit', 2, 'Santa Suit', 6500), skeleton: item('outfit', 2, 'Skeleton Suit', 7500),
  samurai: item('outfit', 3, 'Samurai Armour', 20000), knight: item('outfit', 3, 'Knight Armour', 22000), astro: item('outfit', 3, 'Space Suit', 24000), robot: item('outfit', 3, 'Robot Body', 26000),
  king: item('outfit', 3, 'Royal Robe', 35000), goldsuit: item('outfit', 3, 'Golden Suit', 60000),
  shades: item('face', 0, 'Sunglasses', 500), nose: item('face', 0, 'Clown Nose', 300), tache: item('face', 0, 'Moustache', 400), patch: item('face', 0, 'Eye Patch', 400),
  round: item('face', 1, 'Round Glasses', 1500), heart: item('face', 1, 'Heart Glasses', 1700), star: item('face', 1, 'Star Glasses', 1700), beard: item('face', 1, 'White Beard', 1600),
  gasmask: item('face', 2, 'Gas Mask', 4500), hockey: item('face', 2, 'Hockey Mask', 4500), visor: item('face', 2, 'Neon Visor', 5500), deal: item('face', 2, 'Pixel Glasses', 5000),
  robomask: item('face', 3, 'Robot Mask', 14000), goldmask: item('face', 3, 'Golden Mask', 28000),
  cape: item('back', 0, 'Red Cape', 900), school: item('back', 0, 'School Bag', 600), guitar: item('back', 1, 'Guitar', 2500), shell: item('back', 1, 'Turtle Shell', 2300),
  shield: item('back', 1, 'Round Shield', 2600), balloons: item('back', 1, 'Balloons', 2000), katanas: item('back', 2, 'Two Katanas', 6500), jetpack: item('back', 2, 'Jetpack', 8000),
  batwings: item('back', 2, 'Demon Wings', 9000), angel: item('back', 3, 'Angel Wings', 25000), phoenix: item('back', 3, 'Phoenix Wings', 32000), goldwings: item('back', 3, 'Golden Wings', 75000),
  urban: item('skin', 0, 'Urban Camo', 600, { c: '#8a8f98' }), pinkcamo: item('skin', 0, 'Pink Camo', 700, { c: '#e58ab0' }), checker: item('skin', 0, 'Checkers', 800, { c: '#c9c9c9' }), wood: item('skin', 0, 'Walnut Wood', 900, { c: '#7a4a28' }),
  leopard: item('skin', 1, 'Leopard', 2000, { c: '#d9a55a' }), candy: item('skin', 1, 'Candy Cane', 1900, { c: '#e8545f' }), hex: item('skin', 1, 'Honeycomb', 2100, { c: '#e0a020' }), marble: item('skin', 1, 'White Marble', 2400, { c: '#e8e8ea' }),
  waves: item('skin', 1, 'Great Wave', 2300, { c: '#2f6fb0' }), sunset: item('skin', 2, 'Sunset Drive', 5200, { c: '#ff7a6a' }), circuit: item('skin', 2, 'Circuit Board', 5800, { c: '#2fc46a' }), storm: item('skin', 2, 'Thunderstorm', 6200, { c: '#6a8aff' }),
  toxic: item('skin', 2, 'Toxic Slime', 6000, { c: '#9be82a' }), koi: item('skin', 2, 'Koi Pond', 6800, { c: '#f0723a' }), ruby: item('skin', 3, 'Ruby', 17000, { c: '#d8203a' }), emerald: item('skin', 3, 'Emerald', 19000, { c: '#1fae62' }),
  holo: item('skin', 3, 'Hologram', 24000, { c: '#b8a5ff' }), blackgold: item('skin', 3, 'Black and Gold', 30000, { c: '#a8842f' }),
  black_g: item('glove', 0, 'Sand Gloves', 300, { c: '#c9ad80' }), orange_g: item('glove', 1, 'Orange Gloves', 1200, { c: '#e8792a' }), ice_g: item('glove', 1, 'Ice Gloves', 1300, { c: '#9adcf5' }), toxic_g: item('glove', 2, 'Toxic Gloves', 3800, { c: '#9be82a' }),
  blood_g: item('glove', 2, 'Crimson Gloves', 3800, { c: '#8a0f1e' }), silver_g: item('glove', 3, 'Silver Gloves', 10000, { c: '#d5dce6' }),
  k_forest: item('knife', 0, 'Forest', 700, { c: '#56663a' }), k_night: item('knife', 0, 'Night', 800, { c: '#2a3350' }), k_rust: item('knife', 0, 'Rust', 900, { c: '#9a5a30' }), k_blue: item('knife', 0, 'Blue Steel', 1200, { c: '#4a6a94' }),
  k_ultra: item('knife', 1, 'Ultraviolet', 3000, { c: '#6a3fc0' }), k_damas: item('knife', 1, 'Damascus Steel', 3200, { c: '#9aa0a8' }), k_hard: item('knife', 1, 'Case Hardened', 3500, { c: '#4f86c4' }), k_web: item('knife', 1, 'Crimson Web', 3800, { c: '#a01624' }),
  k_slaughter: item('knife', 2, 'Slaughter', 8000, { c: '#d02a34' }), k_tiger: item('knife', 2, 'Tiger Tooth', 9000, { c: '#f0a020' }), k_aqua: item('knife', 2, 'Deep Sea', 9000, { c: '#1fa8b8' }), k_cosmic: item('knife', 2, 'Cosmic', 10000, { c: '#8a3fd0' }), k_neon: item('knife', 2, 'Neon Edge', 11000, { c: '#38f0c8' }),
  k_fade: item('knife', 3, 'Fade', 22000, { c: '#f07ab0' }), k_marble: item('knife', 3, 'Marble Fade', 26000, { c: '#e04a4a' }), k_ruby: item('knife', 3, 'Blood Ruby', 30000, { c: '#e01030' }), k_sapphire: item('knife', 3, 'Sapphire', 34000, { c: '#1a50f0' }), k_pearl: item('knife', 3, 'Black Pearl', 40000, { c: '#3a2a5a' }), k_dragon: item('knife', 3, 'Golden Dragon', 50000, { c: '#e0b040' }),
  torange: item('trail', 0, 'Orange Trail', 500, { c: '#ff9a3d' }), tcyan: item('trail', 1, 'Ice Trail', 1500, { c: '#8cf0ff' }), tlime: item('trail', 1, 'Acid Trail', 1500, { c: '#c6ff3d' }), tblack: item('trail', 2, 'Shadow Trail', 4000, { c: '#5a4a7a' }),
  tfire: item('trail', 2, 'Fire Trail', 4500, { c: '#ff5a1f' }), tdiamond: item('trail', 3, 'Diamond Trail', 12000, { c: '#c8f2ff' })
};
export const itemsOf = (slot) => Object.keys(ITEMS).filter(id => ITEMS[id].slot === slot).sort((a, b) => ITEMS[a].price - ITEMS[b].price);
export const CASES = {
  hats: { name: 'Hat Case', price: 900, slots: ['hat'], odds: [0.6, 0.27, 0.105, 0.025] },
  skins: { name: 'Skin Case', price: 1200, slots: ['skin', 'knife'], odds: [0.6, 0.27, 0.105, 0.025] },
  style: { name: 'Style Case', price: 1800, slots: ['outfit', 'face', 'back'], odds: [0.6, 0.27, 0.105, 0.025] },
  vip: { name: 'VIP Case', price: 6000, slots: Object.keys(SLOTS), odds: [0, 0.5, 0.36, 0.14] }
};
export const CASE_MS = 6200, REFUND = 0.4; // something you already own comes back as coins
export function openCase(id, random = Math.random) {
  const c = CASES[id];
  let x = random(), r = 0;
  while (r < 3 && (x -= c.odds[r]) >= 0) r++;
  const list = Object.keys(ITEMS).filter(k => c.slots.includes(ITEMS[k].slot) && ITEMS[k].r === r);
  return list[Math.floor(random() * list.length)];
}

// What a player brings along. It comes from another PC, so only sensible values pass
// ponytail: friends could edit their own save file; an account server would be needed to stop that
export function cleanWallet(w) {
  const own = (Array.isArray(w?.own) ? w.own : []).filter((id, i, a) => typeof id === 'string' && Object.hasOwn(ITEMS, id) && a.indexOf(id) === i), wear = {};
  for (const slot in SLOTS) { const id = w?.wear?.[slot]; if (own.includes(id) && ITEMS[id].slot === slot) wear[slot] = id; }
  const coins = Number.isFinite(w?.coins) ? Math.floor(Math.min(1e9, Math.max(0, w.coins))) : START_COINS;
  return { coins, own, wear };
}

// ---------- the building, behind the stage of the Free Room ----------
export const CZ = { z0: 24.5, z1: 70, x: 22, h: 8.6 };
// The two gates in the south wall of the hall: east into the casino, west into the game room
export const GATE = { x: 17.8, w: 3.6, h: 4.4 };
export const TABLES = { dice: [-11.5, 39], roulette: [0, 39], duel: [11.5, 39], blackjack: [-8.5, 54], baccarat: [8.5, 54] };
export const SLOT_Z = [29.6, 32.6, 35.6, 38.6, 41.6, 44.6], PILLARS = [[-15.5, 31.5], [15.5, 31.5], [-15.5, 47], [15.5, 47], [-15.5, 62], [15.5, 62]];
export const LOOK = { x: 17.6, z: 27.6 }; // the figure that shows what you are looking at
const RED = 0x5c1526, STRIPE = 0x681b2d, GOLD = 0xd9a441, NIGHT = 0x1d1218, LIGHT = 0xffdf9e, PINK = 0xff3d81;
const deco = (x, y, z, w, h, d, c, glow = true) => box(x, y, z, w, h, d, c, { deco: true, glow });
const mid = (CZ.z0 + CZ.z1) / 2, long = CZ.z1 - CZ.z0;
export const CASINO = [
  box(0, -1, mid, 2 * CZ.x + 1, 1, long + 1, 0x2a141b), box(0, CZ.h, mid + 0.2, 2 * CZ.x + 1, 0.5, long + 0.6, 0x6b3a35),
  ...[-1, 1].flatMap(s => [
    // the west wall starts behind the hallway of the game room, see shared/arcade.mjs
    ...(s > 0 ? [box(s * (CZ.x + 0.25), 0, mid, 0.5, CZ.h, long + 1, RED)] : [box(-CZ.x - 0.25, 0, (27.9 + CZ.z1 + 0.5) / 2, 0.5, CZ.h, CZ.z1 + 0.5 - 27.9, RED), box(-CZ.x - 0.25, 0, 24.45, 0.5, 3.8, 0.9, RED), box(-CZ.x - 0.25, 3.8, 25.95, 0.5, CZ.h - 3.8, 3.9, RED)]),
    ...((m, l) => [box(s * (CZ.x - 0.06), 0, m, 0.12, 1.1, l, NIGHT),
      deco(s * (CZ.x - 0.09), 1.1, m, 0.16, 0.07, l, GOLD), deco(s * (CZ.x - 0.12), CZ.h - 0.35, m, 0.24, 0.35, l, GOLD, false), deco(s * (CZ.x - 0.25), CZ.h - 0.4, m, 0.04, 0.05, l, LIGHT)
    ])(s > 0 ? mid : (28.5 + CZ.z1) / 2, s > 0 ? long : CZ.z1 - 28.5)
  ]),
  box(0, 0, CZ.z1 + 0.25, 2 * CZ.x + 1, CZ.h, 0.5, RED), deco(0, 0, CZ.z1 - 0.04, 2 * CZ.x, 1.1, 0.08, NIGHT, false), deco(0, 1.1, CZ.z1 - 0.06, 2 * CZ.x, 0.07, 0.12, GOLD),
  deco(0.65, 0, CZ.z0 + 0.04, 30.7, CZ.h, 0.08, RED, false), deco(0.6, 0, CZ.z0 + 0.1, 30.6, 1.1, 0.06, NIGHT, false), deco(0.6, 1.1, CZ.z0 + 0.12, 30.6, 0.07, 0.12, GOLD),
  // the hallway of the game room seen from in here
  deco(-14.67, 0, 26.6, 0.06, CZ.h, 4.2, RED, false), deco(-18.35, 0, 28.53, 7.3, CZ.h, 0.06, RED, false), deco(-14.63, 0, 26.6, 0.08, 1.1, 4.2, NIGHT, false), deco(-14.61, 1.1, 26.6, 0.12, 0.07, 4.3, GOLD), deco(-18.35, 0, 28.57, 7.3, 1.1, 0.08, NIGHT, false), deco(-18.35, 1.1, 28.59, 7.4, 0.07, 0.12, GOLD),
  // around the gates, and stripes like wallpaper
  deco(GATE.x, GATE.h, CZ.z0 + 0.04, GATE.w, CZ.h - GATE.h, 0.08, RED, false), deco(20.8, 0, CZ.z0 + 0.04, 2.4, CZ.h, 0.08, RED, false),
  ...[-1.86, 1.86].map(k => deco(GATE.x + k, 0, CZ.z0 + 0.06, 0.14, GATE.h, 0.2, GOLD)), deco(GATE.x, GATE.h, CZ.z0 + 0.06, 3.86, 0.14, 0.2, GOLD),
  ...Array.from({ length: 22 }, (_, i) => CZ.z0 + 1.4 + i * 2.06).flatMap(z => [-1, 1].filter(s => s > 0 || z > 29).map(s => deco(s * (CZ.x - 0.015), 1.17, z, 0.03, 7.08, 1.03, STRIPE, false))),
  ...Array.from({ length: 21 }, (_, i) => (i - 10) * 2.06).flatMap(x => [deco(x, 1.17, CZ.z1 - 0.015, 1.03, 7.4, 0.03, STRIPE, false), ...(Math.abs(x) < 14.2 ? [deco(x, 1.17, CZ.z0 + 0.095, 1.03, 7.4, 0.03, STRIPE, false)] : [])]),
  // ceiling: beams with lamps
  ...[29.5, 36.5, 43.5, 50.5, 57.5, 64.5].flatMap(z => [deco(0, CZ.h - 0.45, z, 2 * CZ.x, 0.45, 0.6, 0x8c5a3a, false), deco(0, CZ.h - 0.49, z, 2 * CZ.x - 4, 0.05, 0.16, LIGHT)]),
  ...[-15.5, 15.5].flatMap(x => [deco(x, CZ.h - 0.4, mid, 0.6, 0.4, long, 0x8c5a3a, false)]),
  // pillars: a box stops you, world.js draws something round
  ...PILLARS.map(([x, z]) => box(x, 0, z, 1.1, CZ.h, 1.1, 0, { hidden: true })),
  // tables and the screens behind them
  ...Object.values(TABLES).flatMap(([x, z]) => [
    box(x, 0, z, 5.6, 1.0, 2.3, 0, { hidden: true }), box(x, 0, z + 2.75, 8, 0.3, 0.5, NIGHT), ...[-3.7, 3.7].map(k => box(x + k, 0.3, z + 2.75, 0.18, 5.5, 0.24, 0x3a2229)),
    box(x, 1.9, z + 2.78, 8, 3.9, 0.2, NIGHT), deco(x, 5.8, z + 2.75, 8.1, 0.1, 0.34, GOLD), deco(x, 1.82, z + 2.75, 8.1, 0.08, 0.34, GOLD)
  ]),
  // slot machines
  ...SLOT_Z.flatMap(z => [
    box(-CZ.x + 0.55, 0, z, 1, 0.75, 1.9, 0x2b1730), box(-CZ.x + 0.3, 0.75, z, 0.5, 2.6, 1.9, 0x3a1f42), ...[-0.9, 0.9].map(k => box(-CZ.x + 0.62, 0.75, z + k, 0.72, 2.6, 0.12, 0x7a2f8f)),
    deco(-CZ.x + 0.62, 3.35, z, 0.8, 0.09, 1.95, GOLD), deco(-CZ.x + 1.06, 0.2, z, 0.03, 0.05, 1.7, PINK), box(-CZ.x + 0.62, 2.5, z, 0.7, 0.85, 1.7, 0x2b1730),
    ...[-0.98, 0.98].map(k => deco(-CZ.x + 0.98, 0.75, z + k, 0.05, 2.6, 0.05, PINK))
  ]),
  // cashier and the stand of the figure in the shop
  box(0, 0, 26.5, 9, 1.05, 0.7, 0x3a2229), deco(0, 1.05, 26.5, 9.2, 0.07, 0.9, GOLD, false), deco(0, 0.12, 26.87, 8.8, 0.05, 0.03, LIGHT),
  box(LOOK.x, 0, LOOK.z, 2.4, 0.3, 2.4, NIGHT), deco(LOOK.x, 0.26, LOOK.z, 2.48, 0.05, 2.48, LIGHT)
];
// In the middle, and straight ahead of the gate
export const CASINO_SPOTS = [[0, 0, 30.5, Math.PI], [GATE.x - 3, 0, 29.6, Math.PI]];
