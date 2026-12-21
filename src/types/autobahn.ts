export type AutobahnShiftingMode = 'auto' | 'manual';

export type AutobahnTimeOfDay = 'morning' | 'day' | 'golden' | 'dusk' | 'night';

export type AutobahnCarId = 'kompakt' | 'tourer' | 'coupe' | 'gt3' | 'hyperion';

export type AutobahnRadioStationId =
  | 'off'
  | 'berlin-house'
  | 'autobahn-synth'
  | 'schwarzwald-lofi'
  | 'munich-rock';

export type AutobahnQuestKind =
  | 'overtakes'
  | 'checkpoint'
  | 'speed-trap'
  | 'emergency-yield'
  | 'smooth-vip';

export type AutobahnRoadId =
  | 'a8-main'
  | 'city-munich'
  | 'landstrasse-b500'
  | 'city-augsburg'
  | 'landstrasse-garmisch';

export type AutobahnRoadKind = 'autobahn' | 'city' | 'landstrasse';

export type AutobahnRegionId =
  | 'a8-munich'
  | 'munich-city'
  | 'isar-bridge'
  | 'schwarzwald'
  | 'fachwerkstadt'
  | 'augsburg-city'
  | 'garmisch-alps'
  | 'alpenpass';

export interface AutobahnCarSpec {
  id: AutobahnCarId;
  name: string;
  classLabel: string;
  priceEur: number;
  horsepower: number;
  topSpeedKmh: number;
  accelForce: number; // m/s^2 base launch pull
  brakeForce: number; // m/s^2
  handling: number; // steering crispness
  massKg: number;
  redlineRpm: number;
  idleRpm: number;
  gears: number; // forward gears
  gearRatios: number[]; // length = gears
  engineVoice: 'i4' | 'tdi' | 'i6' | 'flat6' | 'v10';
  paintHex: string;
  trimHex: string;
  dashAccentHex: string;
  hoodLength: number;
  hoodWidth: number;
  description: string;
}

export const AUTOBAHN_CARS: AutobahnCarSpec[] = [
  {
    id: 'kompakt',
    name: 'Kompakt 1.4 TSI',
    classLabel: 'Hatchback',
    priceEur: 0,
    horsepower: 150,
    topSpeedKmh: 204,
    accelForce: 6.2,
    brakeForce: 11.5,
    handling: 1.0,
    massKg: 1320,
    redlineRpm: 6200,
    idleRpm: 800,
    gears: 5,
    gearRatios: [3.4, 2.05, 1.38, 1.02, 0.78],
    engineVoice: 'i4',
    paintHex: '#4B5563',
    trimHex: '#9CA3AF',
    dashAccentHex: '#10B981',
    hoodLength: 1.45,
    hoodWidth: 1.66,
    description: 'Nimble starter hatchback ideal for village lanes and daily runs.',
  },
  {
    id: 'tourer',
    name: 'Tourer 2.0D Avant',
    classLabel: 'Executive Wagon',
    priceEur: 3500,
    horsepower: 235,
    topSpeedKmh: 245,
    accelForce: 7.9,
    brakeForce: 12.6,
    handling: 1.06,
    massKg: 1580,
    redlineRpm: 5400,
    idleRpm: 750,
    gears: 6,
    gearRatios: [3.7, 2.2, 1.5, 1.12, 0.88, 0.7],
    engineVoice: 'tdi',
    paintHex: '#134E4A',
    trimHex: '#B45309',
    dashAccentHex: '#38BDF8',
    hoodLength: 1.62,
    hoodWidth: 1.74,
    description: 'Planted long-roof cruiser built for effortless Autobahn overtaking.',
  },
  {
    id: 'coupe',
    name: 'Coupé 3.0S BiTurbo',
    classLabel: 'Sport Coupé',
    priceEur: 9000,
    horsepower: 390,
    topSpeedKmh: 288,
    accelForce: 10.6,
    brakeForce: 14.2,
    handling: 1.18,
    massKg: 1510,
    redlineRpm: 7000,
    idleRpm: 850,
    gears: 6,
    gearRatios: [3.85, 2.32, 1.62, 1.22, 0.96, 0.76],
    engineVoice: 'i6',
    paintHex: '#1E3A8A',
    trimHex: '#CBD5E1',
    dashAccentHex: '#F59E0B',
    hoodLength: 1.72,
    hoodWidth: 1.78,
    description: 'Punchy twin-turbo straight-six built for unrestricted fast lanes.',
  },
  {
    id: 'gt3',
    name: 'GT3 RS-Line',
    classLabel: 'Track Coupe',
    priceEur: 22000,
    horsepower: 525,
    topSpeedKmh: 332,
    accelForce: 13.4,
    brakeForce: 16.5,
    handling: 1.32,
    massKg: 1420,
    redlineRpm: 8800,
    idleRpm: 950,
    gears: 7,
    gearRatios: [3.95, 2.55, 1.88, 1.44, 1.18, 0.96, 0.78],
    engineVoice: 'flat6',
    paintHex: '#991B1B',
    trimHex: '#334155',
    dashAccentHex: '#EF4444',
    hoodLength: 1.68,
    hoodWidth: 1.84,
    description: 'Razor-sharp flat-six screaming to 8,800 RPM with carbon cockpit trim.',
  },
  {
    id: 'hyperion',
    name: 'Hyperion V10',
    classLabel: 'Hypercar',
    priceEur: 48000,
    horsepower: 750,
    topSpeedKmh: 405,
    accelForce: 16.8,
    brakeForce: 18.5,
    handling: 1.4,
    massKg: 1360,
    redlineRpm: 9200,
    idleRpm: 1050,
    gears: 7,
    gearRatios: [3.8, 2.48, 1.82, 1.4, 1.12, 0.92, 0.74],
    engineVoice: 'v10',
    paintHex: '#18181B',
    trimHex: '#FACC15',
    dashAccentHex: '#FACC15',
    hoodLength: 1.56,
    hoodWidth: 1.9,
    description: 'Unrestricted V10 Autobahn legend engineered to shatter 400 km/h.',
  },
];

export interface AutobahnRadioStation {
  id: AutobahnRadioStationId;
  name: string;
  freq: string;
  genre: string;
  bpm: number;
}

export const AUTOBAHN_RADIO_STATIONS: AutobahnRadioStation[] = [
  { id: 'off', name: 'Radio Off', freq: '—', genre: 'Ambient Road', bpm: 0 },
  { id: 'berlin-house', name: 'Berlin House FM', freq: '98.4', genre: 'Deep House', bpm: 122 },
  { id: 'autobahn-synth', name: 'Autobahn Synth', freq: '101.7', genre: 'Nightdrive', bpm: 112 },
  { id: 'schwarzwald-lofi', name: 'Schwarzwald Lo-Fi', freq: '92.1', genre: 'Chill Beats', bpm: 84 },
  { id: 'munich-rock', name: 'München Rock', freq: '106.3', genre: 'Driving Rock', bpm: 132 },
];

export interface AutobahnQuest {
  id: string;
  kind: AutobahnQuestKind;
  title: string;
  description: string;
  rewardEur: number;
  progress: number;
  target: number;
  timeRemainingSec: number | null;
  targetRoadS?: number;
  targetSpeedKmh?: number;
}

export interface AutobahnMinimapTraffic {
  x: number;
  z: number;
  emergency: boolean;
  kind: string;
}

export interface AutobahnExitPrompt {
  exitId: string;
  routeBadge: string;
  label: string;
  roadKind: AutobahnRoadKind;
  distanceM: number;
  inExitZone: boolean;
  armed: boolean; // true when player is in right lane or signalling right to take exit
}

export type AutobahnIncidentKind = 'accident' | 'pileup' | 'roadwork' | 'breakdown';

export interface AutobahnIncidentAlert {
  kind: AutobahnIncidentKind;
  title: string;
  laneLabel: string;
  distanceM: number;
}

export interface AutobahnMinimapIncident {
  x: number;
  z: number;
  kind: AutobahnIncidentKind;
}

export interface AutobahnEscortAlert {
  kind: 'vip-escort' | 'oversize';
  title: string;
  subtitle: string;
  distanceM: number;
}

export interface AutobahnMinimapEvent {
  x: number;
  z: number;
  kind: 'vip-escort' | 'oversize';
}

export type PoliceCallKind =
  | 'pileup'
  | 'accident'
  | 'speeder'
  | 'pursuit'
  | 'wrongway'
  | 'streetrace'
  | 'debris'
  | 'check';

export interface PoliceCallState {
  id: string;
  kind: PoliceCallKind;
  codeLabel: string;
  roadBadge: string;
  title: string;
  subtitle: string;
  distanceM: number;
  etaSec: number;
  rewardEur: number;
  accepted: boolean;
  targetX: number;
  targetZ: number;
}

export interface PolicePulloverState {
  phase: 'signaling' | 'stopping' | 'stopped';
  reason: string;
  distanceM: number;
  progressPct: number;
  rewardEur: number;
  targetX: number;
  targetZ: number;
}

export interface PolicePursuitState {
  suspectName: string;
  speedKmh: number;
  distanceM: number;
  integrityPct: number; // 100 = fleeing strong, 0 = disabled by PIT/ramming
  pitHits: number;
  disabled: boolean;
  arrestPct: number;
  rewardEur: number;
  targetX: number;
  targetZ: number;
}

export interface PoliceDutyStats {
  stops: number;
  arrests: number;
  calls: number;
}

export interface AutobahnHudSnapshot {
  speedKmh: number;
  rpm: number;
  redlineRpm: number;
  gear: number; // -1 = R, 0 = N, 1..7 = forward
  shiftingMode: AutobahnShiftingMode;
  shiftHint: 'up' | 'down' | null;
  fuelPct: number;
  headlights: boolean;
  turnSignal: -1 | 0 | 1;
  roadId: AutobahnRoadId;
  roadKind: AutobahnRoadKind;
  roadRouteBadge: string;
  speedLimitKmh: number | null; // null = unrestricted Autobahn
  regionName: string;
  regionHint: string;
  distanceKm: number;
  activeQuest: AutobahnQuest | null;
  availableQuests: AutobahnQuest[];
  noticeText: string | null;
  noticeTone: 'info' | 'cash' | 'warning' | 'emergency';
  emergencyAlert: { active: boolean; kind: 'polizei' | 'ambulance' | 'firetruck'; distanceM: number } | null;
  incidentAlert: AutobahnIncidentAlert | null;
  escortAlert: AutobahnEscortAlert | null;
  exitPrompt: AutobahnExitPrompt | null;
  nearestTrapM: number | null;
  nearGasStation: boolean;
  playerHeadingRad: number;
  playerX: number;
  playerZ: number;
  roadS: number;
  totalRoadLength: number;
  minimapTraffic: AutobahnMinimapTraffic[];
  minimapIncidents: AutobahnMinimapIncident[];
  minimapEvents: AutobahnMinimapEvent[];
  policeMode: boolean;
  policeLightsOn: boolean;
  policeSirenOn: boolean;
  policeCall: PoliceCallState | null;
  policePullover: PolicePulloverState | null;
  policePursuit: PolicePursuitState | null;
  canPullOver: boolean;
  policeStats: PoliceDutyStats;
  vehicleHealthPct: number;
  crashFlash: number; // 0..1 brief red/amber impact pulse
}

export type AutobahnMobileControlsMode = 'auto' | 'on' | 'off';
export type AutobahnMobileSteerStyle = 'buttons' | 'slider';
export type AutobahnGraphicsQuality = 'auto' | 'low' | 'medium' | 'high';

export interface AutobahnProgressStats {
  cashEur: number;
  ownedCars: AutobahnCarId[];
  selectedCarId: AutobahnCarId;
  shiftingMode: AutobahnShiftingMode;
  timeOfDay: AutobahnTimeOfDay;
  radioStation: AutobahnRadioStationId;
  trafficDensity: number; // 0..100
  mobileControls: AutobahnMobileControlsMode;
  mobileSteerStyle: AutobahnMobileSteerStyle;
  graphicsQuality: AutobahnGraphicsQuality;
  questsCompleted: number;
  totalDistanceKm: number;
  bestSpeedKmh: number;
  emergencyYields: number;
  cleanOvertakes: number;
}

export function getAutobahnCar(id: string): AutobahnCarSpec {
  return AUTOBAHN_CARS.find((c) => c.id === id) ?? AUTOBAHN_CARS[0];
}

export const AUTOBAHN_REGION_LABELS: Record<AutobahnRegionId, { name: string; hint: string }> = {
  'a8-munich': { name: 'A8 München – Salzburg', hint: 'Unrestricted 3-Lane Autobahn' },
  'munich-city': { name: 'München Zentrum', hint: 'City Boulevard · Frauenkirche & Shops' },
  'isar-bridge': { name: 'Isar-Brücke', hint: 'River Crossing & Ostpark' },
  schwarzwald: { name: 'B500 Schwarzwald', hint: 'Winding 2-Lane Landstraße' },
  fachwerkstadt: { name: 'Fachwerkstadt', hint: 'Historic Village & Tankstelle 24h' },
  'augsburg-city': { name: 'Augsburg Altstadt', hint: 'City Ring · Rathaus & Industry' },
  'garmisch-alps': { name: 'B23 Garmisch', hint: 'Alpine Landstraße & Lake' },
  alpenpass: { name: 'Alpenpass Panorama', hint: 'Highland Viaduct & Alps' },
};
