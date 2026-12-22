export const MODES_CONFIG = {
  gridshot: {
    id: 'gridshot',
    name: 'Gridshot',
    category: 'Flick · Speed',
    duration: 60,
    maxTargets: 3,
    targetRadius: 0.65,
    targetColor: 0x00f0ff,
    respawnInstantly: true,
    scorePerHit: 1000,
    penaltyPerMiss: 150,
    isTracking: false,
    moving: false,
    description: 'Three targets on a wall, each hit spawns the next. The standard warm-up for speed and consistency.'
  },
  spidershot: {
    id: 'spidershot',
    name: 'Spidershot',
    category: 'Flick · Range',
    duration: 60,
    maxTargets: 1, // Central to outer flick
    targetRadius: 0.5,
    targetColor: 0xff0077,
    respawnInstantly: true,
    scorePerHit: 1200,
    penaltyPerMiss: 200,
    isTracking: false,
    moving: false,
    spiderPattern: true,
    description: 'Alternates between a center target and one at a random spot. Trains long flicks and coming back to center.'
  },
  microshot: {
    id: 'microshot',
    name: 'Microshot',
    category: 'Precision',
    duration: 60,
    maxTargets: 2,
    targetRadius: 0.28, // Small micro targets
    targetColor: 0x00ff88,
    respawnInstantly: true,
    scorePerHit: 1500,
    penaltyPerMiss: 250,
    isTracking: false,
    moving: false,
    description: 'Tiny, close-together targets. Small, controlled corrections like a head-level adjustment.'
  },
  tracking: {
    id: 'tracking',
    name: 'Sphere Tracking',
    category: 'Tracking',
    duration: 60,
    maxTargets: 1,
    targetRadius: 0.7,
    targetColor: 0xffaa00,
    respawnInstantly: false,
    scorePerHit: 100, // score per second of lock
    penaltyPerMiss: 0,
    isTracking: true,
    isContinuousTracking: true, // hold the crosshair on the sphere; shooting is optional
    moving: true,
    moveSpeed: 6.5,
    description: 'Keep the crosshair on a sphere that drifts and changes direction. Scored by time on target.'
  },
  reflex360: {
    id: 'reflex360',
    name: 'Reflex 360',
    category: 'Reflex · 360°',
    duration: 60,
    maxTargets: 4,
    targetRadius: 0.6,
    targetColor: 0xbd00ff,
    respawnInstantly: true,
    scorePerHit: 1300,
    penaltyPerMiss: 200,
    isTracking: false,
    moving: false,
    surround360: true, // Targets appear all around 360 degrees
    description: 'Targets appear all around you. Trains wide turns and finding targets outside your view.'
  },
  strafing: {
    id: 'strafing',
    name: 'Strafe Targets',
    category: 'Moving targets',
    duration: 60,
    maxTargets: 3,
    targetRadius: 0.55,
    targetColor: 0x00e5ff,
    respawnInstantly: true,
    scorePerHit: 1100,
    penaltyPerMiss: 150,
    isTracking: false,
    moving: true,
    moveSpeed: 4.8,
    description: 'Targets strafe left and right like players do. Click timing on moving targets.'
  },
  strafe_tracker: {
    id: 'strafe_tracker',
    name: 'Strafe Tracker',
    category: 'Tracking',
    duration: 60,
    maxTargets: 1,
    targetRadius: 1.1,
    targetDistance: 8.5, // Closer competitive duel distance (CS2 / Valorant bot range)
    targetColor: 0x00f0ff,
    respawnInstantly: true,
    scorePerHit: 100, // score per second of lock
    penaltyPerMiss: 0,
    isContinuousTracking: true, // Key flag: lock crosshair on target
    isHumanoid: true, // 3D Humanoid character (head, torso, arms, legs)
    moving: true,
    moveSpeed: 5.2,
    description: 'Follow a humanoid bot doing unpredictable A-D strafes. Scored by time on target.'
  }
};
