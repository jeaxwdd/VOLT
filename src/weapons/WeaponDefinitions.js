// recoil, in degrees: total climb, bullets until most of it is reached, sideways position after
// every 3rd bullet (left is +), random spread of a long spray
export const WEAPON_DEFINITIONS = {
  ak47: {
    id: 'ak47',
    name: 'AK-47',
    category: 'Rifle · CS2',
    fireRate: 600, // RPM (rounds per minute)
    damage: 100,
    magSize: 30,
    reloadTime: 2.43, // seconds, as in the game the gun comes from
    recoil: { climb: 7.2, ramp: 4.5, side: [0, 0.1, -0.5, -1.6, -0.6, 1.5, 2.4, 1.2, -1.4, -2.3, -1], bloom: 0.7 },
    recoilRecovery: 9,
    bulletVelocity: 700,
    automatic: true,
    adsZoom: 1.15,
    scopeType: 'iron',
    viewOffset: { x: 0.115, y: -0.125, z: -0.3 },
    adsOffset: { x: 0, y: -0.088, z: -0.26 },
    gunColor: 0x3d352e, // Classic wood & dark steel
    accentColor: 0x8b5a2b, // Wood stock & handguard
    flashColor: 0xffaa33,
    flashSize: 0.5
  },
  m4a1: {
    id: 'm4a1',
    name: 'M4A1-S',
    category: 'Rifle · CS2',
    fireRate: 600,
    damage: 90,
    magSize: 20,
    reloadTime: 3.07,
    recoil: { climb: 5, ramp: 5, side: [0, 0, 0.4, 1.1, 0.5, -0.8, -1.4], bloom: 0.45 },
    recoilRecovery: 10.5,
    bulletVelocity: 750,
    automatic: true,
    adsZoom: 1.15,
    scopeType: 'iron',
    viewOffset: { x: 0.115, y: -0.125, z: -0.3 },
    adsOffset: { x: 0, y: -0.096, z: -0.26 },
    gunColor: 0x222428,
    accentColor: 0x353b48,
    flashColor: 0x88bbff, // Suppressed flash
    flashSize: 0.2
  },
  vandal: {
    id: 'vandal',
    name: 'Vandal',
    category: 'Rifle · Valorant',
    fireRate: 585,
    damage: 100,
    magSize: 25,
    reloadTime: 2.5,
    recoil: { climb: 6.6, ramp: 4, side: [0, -0.1, 0.5, 1.5, 0.4, -1.5, -2, -0.6, 1.4], bloom: 1 },
    recoilRecovery: 9.5,
    bulletVelocity: 720,
    automatic: true,
    adsZoom: 1.25,
    scopeType: 'holo',
    viewOffset: { x: 0.115, y: -0.13, z: -0.3 },
    adsOffset: { x: 0, y: -0.087, z: -0.26 },
    gunColor: 0x1f1f2e,
    accentColor: 0xff4655, // Valorant red accent
    flashColor: 0xff3366,
    flashSize: 0.45
  },
  deagle: {
    id: 'deagle',
    name: 'Desert Eagle',
    category: 'Pistol · CS2',
    fireRate: 260,
    damage: 100,
    magSize: 7,
    reloadTime: 2.2,
    recoil: { climb: 6.5, ramp: 1.6, side: [0, -0.5, 0.4, -0.3], bloom: 1.6 },
    recoilRecovery: 7.5,
    bulletVelocity: 600,
    automatic: false,
    adsZoom: 1.1,
    scopeType: 'iron',
    viewOffset: { x: 0.1, y: -0.115, z: -0.4 },
    adsOffset: { x: 0, y: -0.083, z: -0.34 },
    gunColor: 0xc0c5ce, // Chrome steel
    accentColor: 0x1e1e1e, // Black grip
    flashColor: 0xffcc44,
    flashSize: 0.6
  },
  usps: {
    id: 'usps',
    name: 'USP-S',
    category: 'Pistol · CS2',
    fireRate: 350,
    damage: 70,
    magSize: 12,
    reloadTime: 2.17,
    recoil: { climb: 5, ramp: 2.4, side: [0, 0.3, -0.3, 0.2, -0.2], bloom: 0.8 },
    recoilRecovery: 12,
    bulletVelocity: 550,
    automatic: false,
    adsZoom: 1.1,
    scopeType: 'iron',
    viewOffset: { x: 0.1, y: -0.11, z: -0.4 },
    adsOffset: { x: 0, y: -0.074, z: -0.34 },
    gunColor: 0x2b2d42,
    accentColor: 0x8d99ae,
    flashColor: 0x88ccff,
    flashSize: 0.2
  },
  glock: {
    id: 'glock',
    name: 'Glock-18',
    category: 'Pistol · CS2',
    fireRate: 400,
    damage: 60,
    magSize: 20,
    reloadTime: 2.27,
    recoil: { climb: 5.2, ramp: 3, side: [0, -0.4, 0.4, -0.5, 0.3, -0.3, 0.4], bloom: 1 },
    recoilRecovery: 11,
    bulletVelocity: 500,
    automatic: false,
    adsZoom: 1.08,
    scopeType: 'iron',
    viewOffset: { x: 0.1, y: -0.11, z: -0.4 },
    adsOffset: { x: 0, y: -0.074, z: -0.34 },
    gunColor: 0x1a1a1a,
    accentColor: 0x333333,
    flashColor: 0xffaa22,
    flashSize: 0.35
  },
  awp: {
    id: 'awp',
    name: 'AWP',
    category: 'Sniper · CS2',
    fireRate: 45,
    damage: 200,
    magSize: 5,
    reloadTime: 3.67,
    recoil: { climb: 5.5, ramp: 1.2, side: [0, -0.3], bloom: 0 },
    recoilRecovery: 5,
    bulletVelocity: 900,
    automatic: false,
    adsZoom: 2.8, // Heavy sniper zoom
    scopeType: 'sniper',
    viewOffset: { x: 0.12, y: -0.14, z: -0.33 },
    adsOffset: { x: 0, y: -0.12, z: -0.3 },
    gunColor: 0x2e4034, // Olive drab
    accentColor: 0x111612,
    flashColor: 0xffbb33,
    flashSize: 0.8
  },
  phantom: {
    id: 'phantom',
    name: 'Phantom',
    category: 'Rifle · Valorant',
    fireRate: 660, // Fast silenced tactical rifle
    damage: 85,
    magSize: 30,
    reloadTime: 2.5,
    recoil: { climb: 5.4, ramp: 5, side: [0, 0, -0.4, -1.1, -0.2, 1.2, 1.7, 0.6, -1, -1.5], bloom: 0.75 },
    recoilRecovery: 10,
    bulletVelocity: 740,
    automatic: true,
    adsZoom: 1.25,
    scopeType: 'holo',
    viewOffset: { x: 0.115, y: -0.13, z: -0.3 },
    adsOffset: { x: 0, y: -0.085, z: -0.26 },
    gunColor: 0x181c24,
    accentColor: 0x00f59b, // Valorant cyan mint accent
    flashColor: 0x00f59b,
    flashSize: 0.25
  },
  mp9: {
    id: 'mp9',
    name: 'MP9',
    category: 'SMG · CS2',
    fireRate: 850, // Ultra high-speed laser SMG
    damage: 48,
    magSize: 30,
    reloadTime: 2.13,
    recoil: { climb: 5.8, ramp: 6, side: [0, 0.3, 0.9, 0.2, -1.1, -1.6, -0.4, 1.2, 1.6, 0.4], bloom: 1.2 },
    recoilRecovery: 11.5,
    bulletVelocity: 620,
    automatic: true,
    adsZoom: 1.1,
    scopeType: 'iron',
    viewOffset: { x: 0.105, y: -0.125, z: -0.36 },
    adsOffset: { x: 0, y: -0.096, z: -0.3 },
    gunColor: 0x242426,
    accentColor: 0xf5a623, // Orange CS2 skin accents
    flashColor: 0xffbb33,
    flashSize: 0.35
  }
};

// The knife is not in the list above: every loop over the guns stays a loop over guns
export const KNIFE = {
  id: 'knife', name: 'Knife', category: 'Knife', fireRate: 140, magSize: 1, reloadTime: 0, automatic: true, adsZoom: 1, scopeType: 'none',
  recoil: { climb: 0, ramp: 1, side: [0, 0], bloom: 0 }, recoilRecovery: 9,
  viewOffset: { x: 0.15, y: -0.125, z: -0.33 }, adsOffset: { x: 0.15, y: -0.125, z: -0.33 }, flashColor: 0xffaa33, flashSize: 0.1
};
export const weaponDef = (id) => (id === 'knife' || id === 'stab' ? KNIFE : WEAPON_DEFINITIONS[id]);
export const slotOf = (id) => (id === 'knife' ? 'knife' : WEAPON_DEFINITIONS[id]?.category.startsWith('Pistol') ? 'side' : 'main');
// What a player carries: one main gun, one pistol, one knife. Anything else in the save file is replaced
export function cleanLoadout(l, knives) {
  const gun = (id, slot, or) => (typeof id === 'string' && Object.hasOwn(WEAPON_DEFINITIONS, id) && slotOf(id) === slot ? id : or);
  return { main: gun(l?.main, 'main', 'ak47'), side: gun(l?.side, 'side', 'deagle'), knife: Object.hasOwn(knives, l?.knife ?? '') ? l.knife : 'karambit' };
}
