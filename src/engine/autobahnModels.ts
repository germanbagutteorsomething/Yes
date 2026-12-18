import * as THREE from 'three';
import type {
  AutobahnCarSpec,
  AutobahnRadioStationId,
  AutobahnShiftingMode,
} from '../types/autobahn';
import { AUTOBAHN_RADIO_STATIONS } from '../types/autobahn';

export type TrafficVehicleKind =
  | 'sedan'
  | 'hatchback'
  | 'suv'
  | 'van'
  | 'truck'
  | 'polizei'
  | 'ambulance'
  | 'firetruck';

export interface TrafficMeshBundle {
  group: THREE.Group;
  length: number;
  width: number;
  brakeMat: THREE.MeshStandardMaterial;
  headMat: THREE.MeshStandardMaterial;
  strobeLeft?: THREE.MeshBasicMaterial;
  strobeRight?: THREE.MeshBasicMaterial;
  strobeGlow?: THREE.PointLight;
  wheels: THREE.Object3D[];
}

export interface CockpitRig {
  group: THREE.Group;
  steeringWheel: THREE.Group;
  gearLever: THREE.Group;
  cabinLight: THREE.PointLight;
  hoodMat: THREE.MeshPhysicalMaterial;
  trimMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  updateCluster: (params: {
    speedKmh: number;
    rpm: number;
    redlineRpm: number;
    gear: number;
    mode: AutobahnShiftingMode;
    fuelPct: number;
    headlights: boolean;
    turnSignal: -1 | 0 | 1;
    blinkOn: boolean;
  }) => void;
  updateRadio: (params: {
    stationId: AutobahnRadioStationId;
    cashEur: number;
    regionName: string;
    questLabel: string | null;
    time: number;
  }) => void;
  applyCarSpec: (car: AutobahnCarSpec) => void;
  dispose: () => void;
}

const WHEEL_GEO = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14);
WHEEL_GEO.rotateZ(Math.PI / 2);
const HUB_GEO = new THREE.CylinderGeometry(0.2, 0.2, 0.25, 10);
HUB_GEO.rotateZ(Math.PI / 2);
const WHEEL_MAT = new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.92, metalness: 0.05 });
const HUB_MAT = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.85 });
const GLASS_MAT = new THREE.MeshPhysicalMaterial({
  color: 0x0f172a,
  roughness: 0.08,
  metalness: 0.2,
  clearcoat: 1.0,
  clearcoatRoughness: 0.06,
});
const PLATE_MAT = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });

function addWheelSet(parent: THREE.Group, xHalf: number, zPositions: number[], radius = 0.36): THREE.Object3D[] {
  const wheels: THREE.Object3D[] = [];
  for (const z of zPositions) {
    for (const sgn of [-1, 1]) {
      const wGroup = new THREE.Group();
      wGroup.position.set(xHalf * sgn, radius, z);
      const scale = radius / 0.36;
      wGroup.scale.set(1, scale, scale);
      wGroup.add(new THREE.Mesh(WHEEL_GEO, WHEEL_MAT));
      wGroup.add(new THREE.Mesh(HUB_GEO, HUB_MAT));
      parent.add(wGroup);
      wheels.push(wGroup);
    }
  }
  return wheels;
}

export function buildTrafficVehicle(kind: TrafficVehicleKind, colorHex?: string): TrafficMeshBundle {
  const group = new THREE.Group();
  const isEmergency = kind === 'polizei' || kind === 'ambulance' || kind === 'firetruck';

  const bodyHex =
    colorHex ??
    (kind === 'polizei'
      ? '#cfd6df'
      : kind === 'ambulance'
        ? '#f8fafc'
        : kind === 'firetruck'
          ? '#b91c1c'
          : kind === 'van'
            ? '#e5e7eb'
            : kind === 'truck'
              ? '#1e3a5f'
              : '#374151');

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: bodyHex,
    roughness: 0.28,
    metalness: kind === 'van' || kind === 'ambulance' ? 0.15 : 0.58,
    clearcoat: 0.9,
    clearcoatRoughness: 0.16,
  });

  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfef08a,
    emissiveIntensity: 0.95,
    roughness: 0.1,
  });

  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    emissive: 0xef4444,
    emissiveIntensity: 0.55,
    roughness: 0.25,
  });

  let width = 1.92;
  let length = 4.55;
  let wheels: THREE.Object3D[] = [];
  let strobeLeft: THREE.MeshBasicMaterial | undefined;
  let strobeRight: THREE.MeshBasicMaterial | undefined;
  let strobeGlow: THREE.PointLight | undefined;

  if (kind === 'sedan' || kind === 'polizei') {
    length = 4.65;
    width = 1.9;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.72, 4.55), bodyMat);
    lower.position.y = 0.68;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.56, 2.25), bodyMat);
    cabin.position.set(0, 1.28, -0.18);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.44, 2.02), GLASS_MAT);
    glass.position.set(0, 1.27, -0.18);
    const grill = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.28, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 })
    );
    grill.position.set(0, 0.62, 2.28);
    group.add(lower, cabin, glass, grill);

    if (kind === 'polizei') {
      // German Polizei blue & fluorescent yellow livery stripes
      const blueMat = new THREE.MeshStandardMaterial({ color: 0x0b4ea2, roughness: 0.35, metalness: 0.3 });
      const yellowMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xa16207,
        emissiveIntensity: 0.25,
        roughness: 0.4,
      });
      const sideStripeL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 4.56), blueMat);
      sideStripeL.position.set(-0.94, 0.74, 0);
      const sideStripeR = sideStripeL.clone();
      sideStripeR.position.x = 0.94;
      const hiVisL = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.08, 4.56), yellowMat);
      hiVisL.position.set(-0.94, 0.62, 0);
      const hiVisR = hiVisL.clone();
      hiVisR.position.x = 0.94;
      const hoodBlue = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.06, 1.15), blueMat);
      hoodBlue.position.set(0, 1.04, 1.48);
      group.add(sideStripeL, sideStripeR, hiVisL, hiVisR, hoodBlue);
    }
    wheels = addWheelSet(group, 0.92, [-1.42, 1.42]);
  } else if (kind === 'hatchback') {
    length = 4.05;
    width = 1.84;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.72, 3.95), bodyMat);
    lower.position.y = 0.66;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.58, 2.35), bodyMat);
    cabin.position.set(0, 1.28, -0.58);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.45, 2.08), GLASS_MAT);
    glass.position.set(0, 1.27, -0.58);
    group.add(lower, cabin, glass);
    wheels = addWheelSet(group, 0.89, [-1.25, 1.22]);
  } else if (kind === 'suv') {
    length = 4.8;
    width = 2.02;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.92, 4.7), bodyMat);
    lower.position.y = 0.84;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.66, 2.75), bodyMat);
    cabin.position.set(0, 1.6, -0.45);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.52, 2.48), GLASS_MAT);
    glass.position.set(0, 1.59, -0.45);
    group.add(lower, cabin, glass);
    wheels = addWheelSet(group, 0.98, [-1.48, 1.48], 0.42);
  } else if (kind === 'van' || kind === 'ambulance') {
    length = 5.4;
    width = 2.12;
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.15, 3.85), bodyMat);
    cargo.position.set(0, 1.46, -0.75);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(2.04, 1.15, 1.65), bodyMat);
    nose.position.set(0, 0.98, 1.82);
    const wind = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.72, 0.85), GLASS_MAT);
    wind.position.set(0, 1.62, 1.45);
    group.add(cargo, nose, wind);

    if (kind === 'ambulance') {
      const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 });
      const stripeL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.35, 3.9), redMat);
      stripeL.position.set(-1.05, 1.35, -0.75);
      const stripeR = stripeL.clone();
      stripeR.position.x = 1.05;
      const rearCrossV = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.88, 0.08), redMat);
      rearCrossV.position.set(0, 1.72, -2.69);
      const rearCrossH = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.24, 0.08), redMat);
      rearCrossH.position.set(0, 1.72, -2.69);
      group.add(stripeL, stripeR, rearCrossV, rearCrossH);
    }
    wheels = addWheelSet(group, 1.02, [-1.7, 1.85], 0.4);
  } else if (kind === 'firetruck') {
    length = 7.4;
    width = 2.45;
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.42, 2.38, 7.2), bodyMat);
    body.position.set(0, 1.62, 0);
    const shutterMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.65, roughness: 0.35 });
    const shutterL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.5, 4.1), shutterMat);
    shutterL.position.set(-1.21, 1.42, -0.8);
    const shutterR = shutterL.clone();
    shutterR.position.x = 1.21;
    const wind = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.88, 0.14), GLASS_MAT);
    wind.position.set(0, 2.02, 3.58);
    const whiteBand = new THREE.Mesh(
      new THREE.BoxGeometry(2.46, 0.26, 7.22),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
    );
    whiteBand.position.y = 1.1;
    const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.24, 5.2), shutterMat);
    ladder.position.set(0, 2.94, -0.5);
    group.add(body, shutterL, shutterR, wind, whiteBand, ladder);
    wheels = addWheelSet(group, 1.16, [-2.15, 2.3], 0.48);
  } else {
    // Semi truck + long European trailer
    length = 12.2;
    width = 2.48;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.44, 2.65, 2.75), bodyMat);
    cab.position.set(0, 1.82, 4.5);
    const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.88, 0.16), GLASS_MAT);
    cabGlass.position.set(0, 2.28, 5.84);
    const trailerMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 });
    const trailer = new THREE.Mesh(new THREE.BoxGeometry(2.48, 2.95, 9.2), trailerMat);
    trailer.position.set(0, 2.3, -1.6);
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.4, 11.2),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 })
    );
    chassis.position.set(0, 0.72, -0.1);
    group.add(cab, cabGlass, trailer, chassis);
    wheels = addWheelSet(group, 1.16, [-4.3, -2.9, 2.4, 4.8], 0.48);
  }

  // Headlights (+Z front) & brake taillights (-Z rear)
  const zFront = length / 2 - 0.04;
  const zRear = -length / 2 + 0.04;
  const lampGeo = new THREE.BoxGeometry(0.38, 0.18, 0.08);
  for (const sgn of [-1, 1]) {
    const hl = new THREE.Mesh(lampGeo, headMat);
    hl.position.set((width * 0.36) * sgn, kind === 'truck' ? 0.92 : 0.74, zFront);
    const tl = new THREE.Mesh(lampGeo, brakeMat);
    tl.position.set((width * 0.36) * sgn, kind === 'truck' ? 0.88 : 0.78, zRear);
    group.add(hl, tl);
  }

  // German rear license plate
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.04), PLATE_MAT);
  plate.position.set(0, kind === 'truck' ? 0.68 : 0.54, zRear - 0.01);
  group.add(plate);

  // Side mirrors (on passenger vehicles & emergency)
  const mirGeo = new THREE.BoxGeometry(0.24, 0.14, 0.18);
  for (const sgn of [-1, 1]) {
    const mir = new THREE.Mesh(mirGeo, bodyMat);
    mir.position.set((width / 2 + 0.1) * sgn, kind === 'truck' ? 2.15 : 1.18, kind === 'truck' ? 5.1 : 0.68);
    group.add(mir);
  }

  // Emergency roof blue LED lightbar
  if (isEmergency) {
    strobeLeft = new THREE.MeshBasicMaterial({ color: 0x3b82f6 });
    strobeRight = new THREE.MeshBasicMaterial({ color: 0x0ea5e9 });
    const barY = kind === 'polizei' ? 1.62 : kind === 'firetruck' ? 2.9 : 2.6;
    const barZ = kind === 'polizei' ? -0.1 : kind === 'firetruck' ? 2.6 : 1.5;
    const barBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.24, 0.08, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x1e293b })
    );
    barBase.position.set(0, barY, barZ);
    const podL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.24), strobeLeft);
    podL.position.set(-0.34, barY + 0.08, barZ);
    const podR = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.24), strobeRight);
    podR.position.set(0.34, barY + 0.08, barZ);
    strobeGlow = new THREE.PointLight(0x3b82f6, 0, 26);
    strobeGlow.position.set(0, barY + 0.4, barZ);
    group.add(barBase, podL, podR, strobeGlow);
  }

  return { group, length, width, brakeMat, headMat, strobeLeft, strobeRight, strobeGlow, wheels };
}

export function buildCockpitRig(initialCar: AutobahnCarSpec): CockpitRig {
  const group = new THREE.Group();

  const dashMat = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.78, metalness: 0.08 });
  const trimMat = new THREE.MeshStandardMaterial({
    color: initialCar.trimHex,
    roughness: 0.34,
    metalness: 0.65,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: initialCar.dashAccentHex,
    emissive: initialCar.dashAccentHex,
    emissiveIntensity: 0.65,
    roughness: 0.3,
  });
  const hoodMat = new THREE.MeshPhysicalMaterial({
    color: initialCar.paintHex,
    roughness: 0.24,
    metalness: 0.65,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
  });

  // Visible painted hood sloping forward out the windshield (authentic first-person cue!)
  const hoodMesh = new THREE.Mesh(
    new THREE.BoxGeometry(initialCar.hoodWidth, 0.08, initialCar.hoodLength),
    hoodMat
  );
  hoodMesh.position.set(0.28, -0.44, -1.55);
  hoodMesh.rotation.x = 0.07;
  group.add(hoodMesh);

  // Subtle hood power bulge creases
  const ridgeGeo = new THREE.BoxGeometry(0.06, 0.04, initialCar.hoodLength * 0.85);
  const ridgeL = new THREE.Mesh(ridgeGeo, hoodMat);
  ridgeL.position.set(-0.22, -0.39, -1.55);
  ridgeL.rotation.x = 0.07;
  const ridgeR = ridgeL.clone();
  ridgeR.position.x = 0.78;
  group.add(ridgeL, ridgeR);

  // Main upper sculpted dashboard cowl (driver seated at x=0, passenger extends right +X)
  const dashTop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.26, 0.78), dashMat);
  dashTop.position.set(0.32, -0.38, -0.78);
  dashTop.rotation.x = -0.06;
  group.add(dashTop);

  const dashFace = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.34, 0.22), dashMat);
  dashFace.position.set(0.32, -0.56, -0.48);
  group.add(dashFace);

  // Metallic interior trim bar + glowing ambient LED strip
  const trimBar = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.036, 0.04), trimMat);
  trimBar.position.set(0.32, -0.41, -0.38);
  const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.012, 0.02), accentMat);
  ledStrip.position.set(0.32, -0.435, -0.37);
  group.add(trimBar, ledStrip);

  // Hooded binnacle behind steering wheel for instrument cluster
  const binnacle = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.2, 0.22), dashMat);
  binnacle.position.set(0, -0.17, -0.54);
  group.add(binnacle);

  // Instrument cluster canvas texture
  const clusterCanvas = document.createElement('canvas');
  clusterCanvas.width = 512;
  clusterCanvas.height = 200;
  const clusterCtx = clusterCanvas.getContext('2d')!;
  const clusterTex = new THREE.CanvasTexture(clusterCanvas);
  clusterTex.colorSpace = THREE.SRGBColorSpace;
  const clusterMat = new THREE.MeshBasicMaterial({ map: clusterTex });
  const clusterScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.155), clusterMat);
  clusterScreen.position.set(0, -0.18, -0.425);
  clusterScreen.rotation.x = -0.08;
  group.add(clusterScreen);

  // Center console Radio Infotainment Screen angled slightly toward driver
  const radioCanvas = document.createElement('canvas');
  radioCanvas.width = 512;
  radioCanvas.height = 260;
  const radioCtx = radioCanvas.getContext('2d')!;
  const radioTex = new THREE.CanvasTexture(radioCanvas);
  radioTex.colorSpace = THREE.SRGBColorSpace;
  const radioMat = new THREE.MeshBasicMaterial({ map: radioTex });
  const radioBezel = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.04), new THREE.MeshStandardMaterial({ color: 0x090b0f, roughness: 0.25 }));
  radioBezel.position.set(0.44, -0.21, -0.48);
  radioBezel.rotation.y = -0.22;
  const radioScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.175), radioMat);
  radioScreen.position.set(0, 0, 0.022);
  radioBezel.add(radioScreen);
  group.add(radioBezel);

  // Lower center console tunnel + moving Gear Shifter Lever
  const consoleBase = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.72), dashMat);
  consoleBase.position.set(0.44, -0.66, -0.28);
  group.add(consoleBase);

  const gatePlate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.015, 0.18), trimMat);
  gatePlate.position.set(0.44, -0.535, -0.34);
  group.add(gatePlate);

  const gearLever = new THREE.Group();
  gearLever.position.set(0.44, -0.53, -0.34);
  const stalk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.014, 0.15, 8),
    new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.85, roughness: 0.2 })
  );
  stalk.position.y = 0.075;
  const knob = new THREE.Mesh(
    new THREE.SphereGeometry(0.032, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.3 })
  );
  knob.position.y = 0.155;
  const knobRing = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 8, 16), accentMat);
  knobRing.rotation.x = Math.PI / 2;
  knobRing.position.y = 0.172;
  gearLever.add(stalk, knob, knobRing);
  group.add(gearLever);

  // Slim A-pillars & roof header framing unobstructed windshield
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.88 });
  const pillarGeo = new THREE.BoxGeometry(0.075, 0.96, 0.09);
  const aPillarL = new THREE.Mesh(pillarGeo, pillarMat);
  aPillarL.position.set(-0.62, 0.18, -0.45);
  aPillarL.rotation.set(0.45, 0, -0.22);
  const aPillarR = new THREE.Mesh(pillarGeo, pillarMat);
  aPillarR.position.set(1.18, 0.18, -0.45);
  aPillarR.rotation.set(0.45, 0, 0.22);
  const roofBar = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.09, 0.24), pillarMat);
  roofBar.position.set(0.28, 0.56, -0.26);
  group.add(aPillarL, aPillarR, roofBar);

  // Interior Rearview Mirror hanging from windshield top
  const rvMount = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.09, 6), pillarMat);
  rvMount.position.set(0.42, 0.44, -0.34);
  const rvMirror = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.068, 0.024),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.15, metalness: 0.85 })
  );
  rvMirror.position.set(0.42, 0.39, -0.35);
  group.add(rvMount, rvMirror);

  // Exterior Left & Right side wing mirrors visible at bottom corners
  const mirrorCapL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.08), hoodMat);
  mirrorCapL.position.set(-0.82, -0.14, -0.62);
  const mirrorGlassL = new THREE.Mesh(
    new THREE.PlaneGeometry(0.15, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.08, metalness: 0.92 })
  );
  mirrorGlassL.position.set(-0.82, -0.14, -0.578);
  group.add(mirrorCapL, mirrorGlassL);

  // Rotating flat-bottom Sport Steering Wheel
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0, -0.24, -0.33);
  steeringWheel.rotation.x = -0.18;

  const rimMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.55, metalness: 0.12 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.019, 10, 28), rimMat);
  const topMarker = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.036, 0.042), accentMat);
  topMarker.position.set(0, 0.162, 0);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.068, 0.042, 16), rimMat);
  hub.rotation.x = Math.PI / 2;
  const crest = new THREE.Mesh(new THREE.RingGeometry(0.018, 0.025, 16), trimMat);
  crest.position.set(0, 0, 0.023);

  const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.034, 0.018), trimMat);
  const spokeB = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.13, 0.018), trimMat);
  spokeB.position.set(0, -0.075, 0);

  // Paddle shifters behind wheel
  const paddleL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.072, 0.008), trimMat);
  paddleL.position.set(-0.105, 0.02, -0.028);
  const paddleR = paddleL.clone();
  paddleR.position.x = 0.105;

  steeringWheel.add(rim, topMarker, hub, crest, spokeH, spokeB, paddleL, paddleR);
  group.add(steeringWheel);

  // Soft interior dash illumination (stronger at night)
  const cabinLight = new THREE.PointLight(0xe0f2fe, 0.25, 2.2);
  cabinLight.position.set(0.22, 0.25, -0.18);
  group.add(cabinLight);

  let accentHex = initialCar.dashAccentHex;
  let lastClusterAt = 0;
  let lastRadioAt = 0;

  const updateCluster: CockpitRig['updateCluster'] = (params) => {
    const now = performance.now();
    if (now - lastClusterAt < 45) return;
    lastClusterAt = now;

    const ctx = clusterCtx;
    ctx.fillStyle = '#070a0f';
    ctx.fillRect(0, 0, 512, 200);

    // Subtle glowing top line
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 512, 5);

    // Left Tachometer arc
    const tx = 112;
    const ty = 112;
    const r = 74;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.arc(tx, ty, r, Math.PI * 0.78, Math.PI * 2.22);
    ctx.stroke();

    const rpmNorm = Math.max(0, Math.min(1.04, params.rpm / Math.max(1000, params.redlineRpm)));
    const startA = Math.PI * 0.78;
    const sweep = Math.PI * 1.44;
    ctx.strokeStyle = rpmNorm > 0.88 ? '#ef4444' : accentHex;
    ctx.beginPath();
    ctx.arc(tx, ty, r, startA, startA + sweep * rpmNorm);
    ctx.stroke();

    // Redline marker tick
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(tx, ty, r + 9, startA + sweep * 0.85, startA + sweep);
    ctx.stroke();

    // Needle
    const na = startA + sweep * rpmNorm;
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + Math.cos(na) * (r - 8), ty + Math.sin(na) * (r - 8));
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 16px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RPM', tx, ty + 32);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 18px monospace';
    ctx.fillText((params.rpm / 1000).toFixed(1) + 'k', tx, ty + 52);

    // Center Digital Speedometer
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 68px monospace';
    ctx.fillText(String(Math.round(params.speedKmh)), 272, 108);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 18px Inter, sans-serif';
    ctx.fillText('km/h', 272, 134);

    // Turn Signal arrows
    ctx.font = 'bold 28px sans-serif';
    ctx.fillStyle = params.turnSignal === -1 && params.blinkOn ? '#22c55e' : '#1e293b';
    ctx.fillText('◀', 216, 44);
    ctx.fillStyle = params.turnSignal === 1 && params.blinkOn ? '#22c55e' : '#1e293b';
    ctx.fillText('▶', 328, 44);

    // Headlight indicator
    ctx.fillStyle = params.headlights ? '#38bdf8' : '#1e293b';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('LIGHT', 272, 42);

    // Right panel: Gear + Shift Mode + Fuel bar
    const gx = 420;
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(gx - 42, 34, 84, 72, 10);
    ctx.fill();
    ctx.stroke();

    const gText = params.gear === -1 ? 'R' : params.gear === 0 ? 'N' : String(params.gear);
    ctx.fillStyle = params.gear === -1 ? '#f87171' : accentHex;
    ctx.font = 'bold 48px monospace';
    ctx.fillText(gText, gx, 86);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 16px Inter, sans-serif';
    ctx.fillText(params.mode === 'manual' ? 'MANUAL' : 'AUTO', gx, 128);

    // Fuel bar
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(378, 152, 84, 14);
    ctx.fillStyle = params.fuelPct < 20 ? '#ef4444' : '#22c55e';
    ctx.fillRect(378, 152, (84 * Math.max(0, Math.min(100, params.fuelPct))) / 100, 14);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 13px Inter, sans-serif';
    ctx.fillText('FUEL', 420, 184);

    clusterTex.needsUpdate = true;
  };

  const updateRadio: CockpitRig['updateRadio'] = (params) => {
    const now = performance.now();
    if (now - lastRadioAt < 180) return;
    lastRadioAt = now;

    const ctx = radioCtx;
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, 512, 260);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 512, 8);

    const station = AUTOBAHN_RADIO_STATIONS.find((s) => s.id === params.stationId) ?? AUTOBAHN_RADIO_STATIONS[0];
    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 20px Inter, sans-serif';
    ctx.fillText(`FM ${station.freq}`, 24, 46);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 24px monospace';
    ctx.fillText(`€${Math.round(params.cashEur).toLocaleString()}`, 488, 46);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 34px Inter, sans-serif';
    ctx.fillText(station.name, 24, 96);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 20px Inter, sans-serif';
    ctx.fillText(station.genre, 24, 128);

    // Animated EQ visualizer bars
    for (let i = 0; i < 14; i++) {
      const h =
        params.stationId === 'off'
          ? 6
          : 12 + Math.abs(Math.sin(params.time * 6.5 + i * 0.72)) * 42;
      ctx.fillStyle = accentHex;
      ctx.fillRect(24 + i * 33, 198 - h, 22, h);
    }

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 212, 512, 48);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 19px Inter, sans-serif';
    const bottomText = params.questLabel ? `QUEST: ${params.questLabel}` : params.regionName;
    ctx.fillText(bottomText.slice(0, 36), 24, 243);

    radioTex.needsUpdate = true;
  };

  const applyCarSpec: CockpitRig['applyCarSpec'] = (car) => {
    accentHex = car.dashAccentHex;
    hoodMat.color.set(car.paintHex);
    trimMat.color.set(car.trimHex);
    accentMat.color.set(car.dashAccentHex);
    accentMat.emissive.set(car.dashAccentHex);
    hoodMesh.scale.set(
      car.hoodWidth / initialCar.hoodWidth,
      1,
      car.hoodLength / initialCar.hoodLength
    );
  };

  const dispose = () => {
    clusterTex.dispose();
    radioTex.dispose();
    clusterMat.dispose();
    radioMat.dispose();
    dashMat.dispose();
    trimMat.dispose();
    accentMat.dispose();
    hoodMat.dispose();
  };

  return {
    group,
    steeringWheel,
    gearLever,
    cabinLight,
    hoodMat,
    trimMat,
    accentMat,
    updateCluster,
    updateRadio,
    applyCarSpec,
    dispose,
  };
}
