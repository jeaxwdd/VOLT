// The casino: play money only. Nothing in here can be bought with or turned into real money.
// Rules, odds, things to buy and the building. Used by the room (server) and by the game.
import { box } from './maps.mjs';

export const START_COINS = 5000, CHIPS = [10, 50, 100, 500, 1000, 5000], MAX_BET = 50000, HELP = { below: 100, coins: 300, every: 120000 };
// What playing the rest of the game earns
export const PAY = { kill: 15, win: 150, match: 30, checkpoint: 2, jump: { easy: 0.7, normal: 1, hard: 1.5 }, aim: 150, podium: [400, 200, 100], record: 300, better: 100, zombie: 5, wave: 25 }; // podium: a race on a course; record: taken from somebody else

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

// ---------- video poker: five cards, keep what you like, the rest is changed once. Playing well decides ----------
export const POKER = [['Royal flush', 500], ['Straight flush', 50], ['Four of a kind', 25], ['Full house', 9], ['Flush', 6], ['Straight', 4], ['Three of a kind', 3], ['Two pairs', 2], ['Jacks or better', 1]];
export function pokerHand(cards) { // place in POKER, -1 for nothing
  const r = cards.map(rank).sort((a, b) => a - b), n = Array(13).fill(0), flush = cards.every(c => suit(c) === suit(cards[0]));
  for (const x of r) n[x]++;
  const high = r.join() === '0,9,10,11,12', row = high || (new Set(r).size === 5 && r[4] - r[0] === 4), most = Math.max(...n), pairs = n.filter(x => x === 2).length;
  return flush && high ? 0 : flush && row ? 1 : most === 4 ? 2 : most === 3 && pairs ? 3 : flush ? 4 : row ? 5 : most === 3 ? 6 : pairs === 2 ? 7 : n[0] === 2 || n[10] === 2 || n[11] === 2 || n[12] === 2 ? 8 : -1;
}
export const pokerPay = (cards) => POKER[pokerHand(cards)]?.[1] || 0;
export const deck = (random = Math.random) => { const s = [...Array(52).keys()]; for (let i = 51; i > 0; i--) { const k = Math.floor(random() * (i + 1)); [s[i], s[k]] = [s[k], s[i]]; } return s; };

// The move that loses least at blackjack, for the hint at the table
export function bjBest(cards, up) {
  const { sum, soft } = handValue(cards), d = rank(up) ? Math.min(10, rank(up) + 1) : 11, two = cards.length === 2;
  if (soft) return two && ((sum === 18 && d > 2 && d < 7) || (sum === 17 && d > 2 && d < 7) || (sum > 12 && sum < 17 && d > 3 && d < 7)) ? 'double' : sum > 18 || (sum === 18 && d < 9) ? 'stand' : 'hit';
  if (two && (sum === 11 || (sum === 10 && d < 10) || (sum === 9 && d > 2 && d < 7))) return 'double';
  return sum > 16 || (sum > 12 && d < 7) || (sum === 12 && d > 3 && d < 7) ? 'stand' : 'hit';
}

// Of 100 coins, how many come back on average. Written on a board in the casino; tests/casino.test.mjs checks them
export const BACK_PCT = { 'Coin Duel': 100, Blackjack: 99, Crash: 99, 'Video Poker': 99, Baccarat: 98.5, Dice: 98, Mines: 98, 'Horse Race': 98, Roulette: 97.3, Slots: 97, Plinko: 97, 'Lucky Wheel': 96 };
export const AUTO_OUT = [0, 1.5, 2, 3, 5, 10];

// ---------- things to buy ----------
export const RARITY = [{ name: 'Common', color: '#8fa3bf' }, { name: 'Rare', color: '#4b8bff' }, { name: 'Epic', color: '#b05cff' }, { name: 'Legendary', color: '#f5b93a' }];
export const SLOTS = { char: 'Characters', hat: 'Hats', face: 'Faces', outfit: 'Clothes', back: 'Back', pet: 'Pets', skin: 'Weapon skins', knife: 'Knife skins', glove: 'Gloves', trail: 'Bullet trails', boom: 'Kill effects', dance: 'Dances' };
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
  tfire: item('trail', 2, 'Fire Trail', 4500, { c: '#ff5a1f' }), tdiamond: item('trail', 3, 'Diamond Trail', 12000, { c: '#c8f2ff' }),
  // characters: a head, a skin and mostly a tail. Clothes can be worn over them
  c_bear: item('char', 0, 'Teddy Bear', 1200), c_frog: item('char', 0, 'Frog', 1200), c_pig: item('char', 0, 'Pig', 1000), c_chick: item('char', 0, 'Chicken', 1400),
  c_fox: item('char', 1, 'Fox', 3500), c_panda: item('char', 1, 'Panda', 3500), c_penguin: item('char', 1, 'Penguin', 3200), c_zombie: item('char', 1, 'Zombie', 3800),
  c_tiger: item('char', 2, 'Tiger Warrior', 9000), c_shark: item('char', 2, 'Shark', 9500), c_alien: item('char', 2, 'Alien', 8500), c_bones: item('char', 2, 'Skeleton', 10000),
  c_unicorn: item('char', 3, 'Unicorn', 26000), c_dragon: item('char', 3, 'Dragon', 32000), c_cyborg: item('char', 3, 'Cyborg', 28000), c_statue: item('char', 3, 'Golden Statue', 80000),
  // pets walk or fly behind you
  p_chick: item('pet', 0, 'Chick', 1000), p_turtle: item('pet', 0, 'Little Turtle', 1000), p_slime: item('pet', 0, 'Slime', 1300), p_dog: item('pet', 1, 'Dog', 3500), p_cat: item('pet', 1, 'Cat', 3500), p_bee: item('pet', 1, 'Bee', 3000),
  p_ghost: item('pet', 2, 'Little Ghost', 9000), p_drone: item('pet', 2, 'Drone', 9500), p_robodog: item('pet', 2, 'Robot Dog', 11000), p_dragon: item('pet', 3, 'Baby Dragon', 35000), p_golden: item('pet', 3, 'Golden Cat', 45000),
  // dances, everybody can wave
  d_clap: item('dance', 0, 'Clapping', 500), d_dab: item('dance', 0, 'Dab', 800), d_flex: item('dance', 1, 'Show Muscles', 2000), d_robot: item('dance', 1, 'Robot Dance', 2500), d_jacks: item('dance', 1, 'Jumping Jacks', 1800),
  d_floss: item('dance', 2, 'Floss', 6000), d_disco: item('dance', 2, 'Disco', 6500), d_zeybek: item('dance', 2, 'Zeybek', 7000), d_flip: item('dance', 3, 'Backflip', 15000), d_float: item('dance', 3, 'Levitation', 20000),
  // what happens where somebody went down
  b_confetti: item('boom', 0, 'Confetti', 1200, { c: '#ff5d8f' }), b_water: item('boom', 0, 'Water Balloon', 900, { c: '#4ab8ff' }), b_coins: item('boom', 1, 'Coin Rain', 3000, { c: '#ffc83d' }), b_toxic: item('boom', 1, 'Toxic Cloud', 2800, { c: '#9be82a' }),
  b_bolt: item('boom', 2, 'Lightning Strike', 9000, { c: '#9fc4ff' }), b_firework: item('boom', 2, 'Firework', 8500, { c: '#ff7a3d' }), b_nova: item('boom', 3, 'Supernova', 24000, { c: '#b57cff' }), b_rainbow: item('boom', 3, 'Rainbow Burst', 20000, { c: '#7dffb0' }),
  dots: item('skin', 0, 'Polka Dots', 700, { c: '#f2f2f2' }), plaid: item('skin', 0, 'Red Plaid', 800, { c: '#b02a2a' }), bubble: item('skin', 1, 'Bubblegum', 2000, { c: '#ff9ed2' }), graffiti: item('skin', 1, 'Graffiti', 2400, { c: '#f25a9a' }),
  snake: item('skin', 1, 'Snake Skin', 2200, { c: '#8a9a4a' }), comic: item('skin', 1, 'Comic Book', 2500, { c: '#ffd23f' }), aurora: item('skin', 2, 'Northern Lights', 6400, { c: '#3df0b0' }), bones: item('skin', 2, 'Bone Yard', 5600, { c: '#d8d0bc' }),
  arcade: item('skin', 2, 'Arcade', 6200, { c: '#4a5cff' }), glass: item('skin', 2, 'Stained Glass', 7000, { c: '#e0a83a' }), sapphire: item('skin', 3, 'Sapphire Stone', 18000, { c: '#2050e0' }), bloodmoon: item('skin', 3, 'Blood Moon', 23000, { c: '#c01020' }),
  volt: item('skin', 3, 'VOLT', 35000, { c: '#ff6a3d' }), dragonice: item('skin', 3, 'Ice Dragon', 28000, { c: '#7fe0ff' }),
  k_bone: item('knife', 0, 'Bone', 900, { c: '#e0d6bc' }), k_water: item('knife', 1, 'Bright Water', 3300, { c: '#4a90b8' }), k_auto: item('knife', 2, 'Autotronic', 9500, { c: '#c02030' }), k_aurora: item('knife', 2, 'Aurora', 10500, { c: '#3df0b0' }),
  k_prism: item('knife', 3, 'Prism', 28000, { c: '#b8a5ff' }), k_volt: item('knife', 3, 'High VOLTage', 45000, { c: '#ff6a3d' }),
  sky_g: item('glove', 0, 'Sky Gloves', 300, { c: '#7ab8e8' }), lilac_g: item('glove', 1, 'Lilac Gloves', 1200, { c: '#b9a0e8' }), neon_g: item('glove', 2, 'Neon Gloves', 4000, { c: '#39ffb0' }), volt_g: item('glove', 3, 'VOLT Gloves', 14000, { c: '#ff6a3d' }),
  tcoral: item('trail', 0, 'Coral Trail', 500, { c: '#ff8a7a' }), tmint: item('trail', 1, 'Mint Trail', 1500, { c: '#7dffcf' }), tvolt: item('trail', 3, 'VOLT Trail', 14000, { c: '#ff6a3d' }),
  sprout: item('hat', 0, 'Sprout', 500), flowers: item('hat', 1, 'Flower Crown', 1700), grad: item('hat', 1, 'Graduation Cap', 1900), fin: item('hat', 1, 'Shark Fin', 2100), cake: item('hat', 2, 'Birthday Cake', 5200), ufo: item('hat', 2, 'UFO', 6200),
  disco: item('hat', 3, 'Disco Ball', 20000), voltcrown: item('hat', 3, 'VOLT Crown', 45000),
  gum: item('face', 0, 'Bubble Gum', 500), monocle: item('face', 1, 'Monocle', 1600), snorkel: item('face', 1, 'Diving Mask', 1800), vr: item('face', 2, 'VR Headset', 5200), laser: item('face', 3, 'Laser Eyes', 18000),
  basket: item('outfit', 0, 'Basketball Kit', 900), chefcoat: item('outfit', 1, 'Chef Coat', 2300), fireman: item('outfit', 1, 'Firefighter', 3000), wizrobe: item('outfit', 2, 'Wizard Robe', 7200), cyber: item('outfit', 2, 'Neon Suit', 8000), magma: item('outfit', 3, 'Magma Armour', 38000),
  skate: item('back', 0, 'Skateboard', 900), boombox: item('back', 1, 'Boombox', 2400), surfboard: item('back', 1, 'Surfboard', 2500), greatsword: item('back', 2, 'Giant Sword', 7500), butterfly: item('back', 2, 'Butterfly Wings', 9500), crystal: item('back', 3, 'Crystal Wings', 40000)
};
export const itemsOf = (slot) => Object.keys(ITEMS).filter(id => ITEMS[id].slot === slot).sort((a, b) => ITEMS[a].price - ITEMS[b].price);
export const CASES = {
  hats: { name: 'Hat Case', price: 900, slots: ['hat'], odds: [0.6, 0.27, 0.105, 0.025] },
  skins: { name: 'Skin Case', price: 1200, slots: ['skin', 'knife'], odds: [0.6, 0.27, 0.105, 0.025] },
  style: { name: 'Style Case', price: 1800, slots: ['outfit', 'face', 'back'], odds: [0.6, 0.27, 0.105, 0.025] },
  fun: { name: 'Fun Case', price: 2600, slots: ['char', 'pet', 'dance', 'boom'], odds: [0.6, 0.27, 0.105, 0.025] },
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

// ---------- levels: every coin earned by playing counts, betting does not ----------
export const NO_XP = new Set([...Object.keys(BACK_PCT), 'From the cashier', 'A present', 'You already have it', 'Level up', 'Gift of the day']);
export const xpFor = (level) => 75 * level * (level - 1);          // what it takes in total: 150 for level 2, 6750 for 10, 183750 for 50
export const levelOf = (xp) => Math.floor((1 + Math.sqrt(1 + 4 * xp / 75)) / 2);
export const levelPay = (level) => Math.min(3000, 100 + level * 50);
// Adds to { coins, xp } and pays every level that was reached; gives back that pay
export function gainXp(w, n) {
  const from = levelOf(w.xp || 0);
  w.xp = Math.min(1e9, (w.xp || 0) + n);
  let pay = 0;
  for (let l = from + 1; l <= levelOf(w.xp); l++) pay += levelPay(l);
  w.coins = Math.min(1e9, w.coins + pay);
  return pay;
}
// A present for coming back: more every day in a row, the seventh day is the best and stays that way
export const GIFTS = [300, 400, 500, 650, 800, 1000, 2000];
const dayNo = (day) => Math.round(Date.parse(day + 'T00:00:00Z') / 864e5);
// saved = { day, row }; null when today's present is already taken
export function giftOf(saved, day) {
  const gap = saved?.day ? dayNo(day) - dayNo(saved.day) : 99;
  if (!(gap > 0)) return null;
  const row = gap === 1 ? Math.max(1, Math.floor(saved.row) || 1) + 1 : 1;
  return { day, row, coins: GIFTS[Math.min(row, 7) - 1] };
}

// What a player brings along. It comes from another PC, so only sensible values pass
// ponytail: friends could edit their own save file; an account server would be needed to stop that
export function cleanWallet(w) {
  const own = (Array.isArray(w?.own) ? w.own : []).filter((id, i, a) => typeof id === 'string' && Object.hasOwn(ITEMS, id) && a.indexOf(id) === i), wear = {};
  for (const slot in SLOTS) { const id = w?.wear?.[slot]; if (own.includes(id) && ITEMS[id].slot === slot) wear[slot] = id; }
  const coins = Number.isFinite(w?.coins) ? Math.floor(Math.min(1e9, Math.max(0, w.coins))) : START_COINS;
  const xp = Number.isFinite(w?.xp) ? Math.floor(Math.min(1e9, Math.max(0, w.xp))) : 0;
  return { coins, own, wear, xp };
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
