import type { IncidentCategory, PitchIncident } from '../types/referee';
import type { RefActorRig } from './refereeModels';

export type SoccerPoseKind =
  | 'run'
  | 'slide-tackle'
  | 'two-foot-lunge'
  | 'tripped-fall'
  | 'dive-flop'
  | 'shirt-pull'
  | 'pulled-back'
  | 'handball-extended'
  | 'handball-tucked'
  | 'offside-flag-arm'
  | 'protest'
  | 'plead-innocent'
  | 'injured-down';

export interface PoseInput {
  kind: SoccerPoseKind;
  /** Normalized progress across the incident timeline: -1 (pre-impact) .. 0 (impact) .. +1 (aftermath) */
  tImpact: number;
  strideSpeed: number;
  elapsed: number;
  seed: number;
  stridePhase?: number;
  isKeeper?: boolean;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Applies articulated 3D poses (hips, knees, shoulders, elbows, torso tilt, head turn)
 * identically across the live 3D pitch and the 3D VAR replay monitor.
 */
export function applySoccerPose(rig: RefActorRig, input: PoseInput): void {
  const { kind, tImpact, strideSpeed, elapsed, seed, stridePhase, isKeeper } = input;

  // Reset base pivot defaults cleanly before applying pose
  rig.bodyPivot.position.set(0, 0, 0);
  rig.bodyPivot.rotation.set(0, 0, 0);
  rig.torsoGroup.rotation.set(0, 0, 0);
  rig.headGroup.rotation.set(0, 0, 0);
  rig.leftLeg.rotation.set(0, 0, 0);
  rig.rightLeg.rotation.set(0, 0, 0);
  rig.leftKnee.rotation.set(0, 0, 0);
  rig.rightKnee.rotation.set(0, 0, 0);
  rig.leftArm.rotation.set(0, 0, 0);
  rig.rightArm.rotation.set(0, 0, 0);
  rig.leftElbow.rotation.set(0, 0, 0);
  rig.rightElbow.rotation.set(0, 0, 0);

  if (kind === 'run') {
    if (strideSpeed < 0.35) {
      // Natural athletic idle / ready stance
      const breath = Math.sin(elapsed * 2.1 + seed);
      if (isKeeper) {
        rig.bodyPivot.position.y = -0.04 + breath * 0.015;
        rig.torsoGroup.rotation.x = 0.22;
        rig.leftLeg.rotation.x = -0.25;
        rig.rightLeg.rotation.x = -0.25;
        rig.leftKnee.rotation.x = 0.48;
        rig.rightKnee.rotation.x = 0.48;
        rig.leftArm.rotation.x = -0.45;
        rig.rightArm.rotation.x = -0.45;
        rig.leftArm.rotation.z = -0.32;
        rig.rightArm.rotation.z = 0.32;
        rig.leftElbow.rotation.x = -0.95;
        rig.rightElbow.rotation.x = -0.95;
      } else {
        rig.bodyPivot.position.y = breath * 0.008;
        rig.torsoGroup.rotation.x = 0.04 + breath * 0.015;
        rig.leftArm.rotation.z = -0.09;
        rig.rightArm.rotation.z = 0.09;
        rig.leftElbow.rotation.x = -0.28;
        rig.rightElbow.rotation.x = -0.28;
        rig.headGroup.rotation.y = Math.sin(elapsed * 0.8 + seed) * 0.14;
      }
      return;
    }

    const amp = Math.min(0.72, 0.16 + strideSpeed * 0.068);
    const phase = stridePhase ?? elapsed * 7.8 + seed;
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    rig.bodyPivot.position.y = Math.abs(s) * amp * 0.055;
    rig.torsoGroup.rotation.x = Math.min(0.24, strideSpeed * 0.025);
    rig.torsoGroup.rotation.y = -s * 0.09 * amp;
    rig.leftLeg.rotation.x = s * amp;
    rig.rightLeg.rotation.x = -s * amp;
    rig.leftKnee.rotation.x = Math.max(0.08, -c * amp * 1.15);
    rig.rightKnee.rotation.x = Math.max(0.08, c * amp * 1.15);
    rig.leftArm.rotation.x = -s * amp * 0.72;
    rig.rightArm.rotation.x = s * amp * 0.72;
    rig.leftArm.rotation.z = -0.1;
    rig.rightArm.rotation.z = 0.1;
    rig.leftElbow.rotation.x = -0.78 - Math.max(0, -s) * 0.38;
    rig.rightElbow.rotation.x = -0.78 - Math.max(0, s) * 0.38;
    return;
  }

  if (kind === 'slide-tackle' || kind === 'two-foot-lunge') {
    const enter = smoothstep(-0.48, -0.08, tImpact);
    const exit = smoothstep(0.48, 0.94, tImpact);
    const slideAmt = enter * (1 - exit);

    if (slideAmt > 0.05) {
      rig.bodyPivot.position.y = 0.28 * slideAmt;
      rig.bodyPivot.rotation.x = -1.24 * slideAmt;
      rig.torsoGroup.rotation.x = 0.28 * slideAmt;
      rig.headGroup.rotation.x = 0.42 * slideAmt;
      rig.leftArm.rotation.z = -0.95 * slideAmt;
      rig.rightArm.rotation.z = 0.95 * slideAmt;
      rig.leftArm.rotation.x = 0.3 * slideAmt;
      rig.rightArm.rotation.x = -0.4 * slideAmt;
      rig.leftElbow.rotation.x = -0.45 * slideAmt;
      rig.rightElbow.rotation.x = -0.55 * slideAmt;

      if (kind === 'two-foot-lunge') {
        rig.rightLeg.rotation.x = -1.12 * slideAmt;
        rig.leftLeg.rotation.x = -1.04 * slideAmt;
        rig.rightKnee.rotation.x = 0.08;
        rig.leftKnee.rotation.x = 0.08;
      } else {
        rig.rightLeg.rotation.x = -1.16 * slideAmt;
        rig.rightKnee.rotation.x = 0.08;
        rig.leftLeg.rotation.x = 0.38 * slideAmt;
        rig.leftKnee.rotation.x = 1.28 * slideAmt;
      }
    } else if (tImpact > 0.48) {
      const p = smoothstep(0.48, 0.88, tImpact);
      rig.torsoGroup.rotation.x = 0.12 * p;
      rig.leftArm.rotation.x = -1.05 * p;
      rig.rightArm.rotation.x = -1.05 * p;
      rig.leftArm.rotation.z = -0.55 * p;
      rig.rightArm.rotation.z = 0.55 * p;
      rig.leftElbow.rotation.x = -0.5 * p;
      rig.rightElbow.rotation.x = -0.5 * p;
      rig.headGroup.rotation.y = Math.sin(elapsed * 6 + seed) * 0.22 * p;
    } else {
      const phase = stridePhase ?? elapsed * 9 + seed;
      const s = Math.sin(phase);
      rig.torsoGroup.rotation.x = 0.24;
      rig.leftLeg.rotation.x = s * 0.6;
      rig.rightLeg.rotation.x = -s * 0.6;
      rig.leftKnee.rotation.x = 0.42;
      rig.rightKnee.rotation.x = 0.42;
      rig.leftArm.rotation.x = -s * 0.55;
      rig.rightArm.rotation.x = s * 0.55;
      rig.leftElbow.rotation.x = -0.75;
      rig.rightElbow.rotation.x = -0.75;
    }
    return;
  }

  if (kind === 'tripped-fall') {
    if (tImpact < -0.05) {
      const phase = stridePhase ?? elapsed * 9 + seed;
      const s = Math.sin(phase);
      rig.torsoGroup.rotation.x = 0.22;
      rig.leftLeg.rotation.x = s * 0.58;
      rig.rightLeg.rotation.x = -s * 0.58;
      rig.leftKnee.rotation.x = 0.35;
      rig.rightKnee.rotation.x = 0.35;
      rig.leftArm.rotation.x = -s * 0.5;
      rig.rightArm.rotation.x = s * 0.5;
      rig.leftElbow.rotation.x = -0.7;
      rig.rightElbow.rotation.x = -0.7;
    } else {
      const airU = clamp(tImpact / 0.38, 0, 1);
      const landU = smoothstep(0.28, 0.55, tImpact);
      const arcY = tImpact < 0.42 ? Math.sin(airU * Math.PI) * 0.44 : 0;
      rig.bodyPivot.position.y = 0.22 * landU + arcY;
      rig.bodyPivot.rotation.x = 1.44 * smoothstep(0, 0.35, tImpact);
      rig.bodyPivot.rotation.z = Math.sin(tImpact * 3.8) * 0.24 * landU;

      if (tImpact < 0.35) {
        rig.leftArm.rotation.z = -1.05;
        rig.rightArm.rotation.z = 1.05;
        rig.leftArm.rotation.x = -0.75;
        rig.rightArm.rotation.x = -0.65;
        rig.leftElbow.rotation.x = -0.45;
        rig.rightElbow.rotation.x = -0.45;
        rig.leftLeg.rotation.x = -0.6;
        rig.rightLeg.rotation.x = 0.45;
      } else {
        const writhe = Math.sin(elapsed * 4.5 + seed);
        rig.torsoGroup.rotation.x = -0.3 + writhe * 0.08;
        rig.rightLeg.rotation.x = -0.82;
        rig.rightKnee.rotation.x = 1.22;
        rig.leftLeg.rotation.x = -0.24;
        rig.leftKnee.rotation.x = 0.4;
        rig.leftArm.rotation.x = -1.05 + writhe * 0.1;
        rig.rightArm.rotation.x = -0.85;
        rig.leftElbow.rotation.x = -0.65;
        rig.rightElbow.rotation.x = -0.75;
        rig.headGroup.rotation.x = -0.32;
      }
    }
    return;
  }

  if (kind === 'dive-flop') {
    if (tImpact < -0.08) {
      const phase = stridePhase ?? elapsed * 9 + seed;
      const s = Math.sin(phase);
      rig.torsoGroup.rotation.x = 0.22;
      rig.leftLeg.rotation.x = s * 0.56;
      rig.rightLeg.rotation.x = -s * 0.56;
      rig.leftArm.rotation.x = -s * 0.5;
      rig.rightArm.rotation.x = s * 0.5;
      rig.leftElbow.rotation.x = -0.7;
      rig.rightElbow.rotation.x = -0.7;
    } else {
      const leap = tImpact < 0.35 ? Math.sin(clamp(tImpact / 0.35, 0, 1) * Math.PI) * 0.55 : 0;
      const flop = smoothstep(0.0, 0.38, tImpact);
      rig.bodyPivot.position.y = 0.2 * flop + leap;
      rig.bodyPivot.rotation.x = 1.46 * flop;
      rig.torsoGroup.rotation.x = tImpact < 0.35 ? -0.38 : 0.06;
      rig.leftArm.rotation.z = -1.2 * (1 - 0.3 * smoothstep(0.45, 0.9, tImpact));
      rig.rightArm.rotation.z = 1.2 * (1 - 0.3 * smoothstep(0.45, 0.9, tImpact));
      rig.leftArm.rotation.x = -0.95;
      rig.rightArm.rotation.x = -0.95;
      rig.leftElbow.rotation.x = -0.35;
      rig.rightElbow.rotation.x = -0.35;
      rig.leftKnee.rotation.x = 0.85;
      rig.rightKnee.rotation.x = 0.85;
      if (tImpact > 0.4) {
        rig.headGroup.rotation.x = -0.58;
        rig.headGroup.rotation.y = Math.sin(elapsed * 2.5) * 0.22;
      }
    }
    return;
  }

  if (kind === 'shirt-pull') {
    const grab = smoothstep(-0.25, 0.1, tImpact) * (1 - smoothstep(0.45, 0.85, tImpact));
    if (grab > 0.05) {
      rig.torsoGroup.rotation.x = 0.38 * grab;
      rig.leftArm.rotation.x = -1.35 * grab;
      rig.rightArm.rotation.x = -1.45 * grab;
      rig.leftElbow.rotation.x = -0.45 * grab;
      rig.rightElbow.rotation.x = -0.35 * grab;
      rig.leftArm.rotation.z = 0.2 * grab;
      rig.rightArm.rotation.z = -0.2 * grab;
      rig.leftLeg.rotation.x = -0.42 * grab;
      rig.rightLeg.rotation.x = 0.52 * grab;
      rig.rightKnee.rotation.x = 0.6 * grab;
    } else {
      const s = Math.sin((stridePhase ?? elapsed * 8) + seed);
      rig.torsoGroup.rotation.x = 0.2;
      rig.leftLeg.rotation.x = s * 0.48;
      rig.rightLeg.rotation.x = -s * 0.48;
      rig.leftArm.rotation.x = -0.95;
      rig.rightArm.rotation.x = -0.95;
      rig.leftElbow.rotation.x = -0.4;
      rig.rightElbow.rotation.x = -0.4;
    }
    return;
  }

  if (kind === 'pulled-back') {
    if (tImpact < -0.05) {
      const s = Math.sin((stridePhase ?? elapsed * 8) + seed);
      rig.torsoGroup.rotation.x = 0.24;
      rig.leftLeg.rotation.x = s * 0.55;
      rig.rightLeg.rotation.x = -s * 0.55;
      rig.leftElbow.rotation.x = -0.7;
      rig.rightElbow.rotation.x = -0.7;
    } else {
      const yank = smoothstep(-0.02, 0.38, tImpact);
      rig.bodyPivot.position.y = 0.32 * yank;
      rig.bodyPivot.rotation.x = -1.08 * yank;
      rig.torsoGroup.rotation.x = -0.22 * yank;
      rig.leftArm.rotation.x = -1.85 * yank;
      rig.rightArm.rotation.x = -1.75 * yank;
      rig.leftElbow.rotation.x = -0.4 * yank;
      rig.rightElbow.rotation.x = -0.4 * yank;
      rig.leftArm.rotation.z = -0.55 * yank;
      rig.rightArm.rotation.z = 0.55 * yank;
      rig.leftLeg.rotation.x = -0.5 * yank;
      rig.rightLeg.rotation.x = -0.32 * yank;
      rig.leftKnee.rotation.x = 0.8 * yank;
    }
    return;
  }

  if (kind === 'handball-extended' || kind === 'handball-tucked') {
    const jump = Math.sin(clamp((tImpact + 0.3) / 0.6, 0, 1) * Math.PI) * 0.32;
    rig.bodyPivot.position.y = Math.max(0, jump);
    rig.torsoGroup.rotation.y = 0.35;
    if (kind === 'handball-extended') {
      rig.rightArm.rotation.z = 1.44;
      rig.rightArm.rotation.x = -0.28;
      rig.rightElbow.rotation.x = -0.15;
      rig.leftArm.rotation.z = -0.7;
      rig.leftArm.rotation.x = -0.22;
      rig.leftElbow.rotation.x = -0.45;
    } else {
      rig.leftArm.rotation.z = 0.24;
      rig.rightArm.rotation.z = -0.24;
      rig.leftArm.rotation.x = -0.62;
      rig.rightArm.rotation.x = -0.62;
      rig.leftElbow.rotation.x = -0.85;
      rig.rightElbow.rotation.x = -0.85;
    }
    return;
  }

  if (kind === 'offside-flag-arm') {
    rig.rightArm.rotation.x = -2.85;
    rig.rightArm.rotation.z = 0.12;
    rig.leftArm.rotation.x = -0.4;
    rig.leftElbow.rotation.x = -0.5;
    rig.headGroup.rotation.y = Math.sin(elapsed * 3.5 + seed) * 0.2;
    return;
  }

  if (kind === 'plead-innocent') {
    const wave = Math.sin(elapsed * 4.5 + seed);
    rig.torsoGroup.rotation.x = 0.12;
    rig.leftArm.rotation.x = -1.15 + wave * 0.14;
    rig.rightArm.rotation.x = -1.15 - wave * 0.14;
    rig.leftArm.rotation.z = -0.6;
    rig.rightArm.rotation.z = 0.6;
    rig.leftElbow.rotation.x = -0.55;
    rig.rightElbow.rotation.x = -0.55;
    rig.headGroup.rotation.y = Math.sin(elapsed * 5.5 + seed) * 0.24;
    return;
  }

  if (kind === 'injured-down') {
    const writhe = Math.sin(elapsed * 3.8 + seed);
    rig.bodyPivot.position.y = 0.22;
    rig.bodyPivot.rotation.x = 1.38;
    rig.bodyPivot.rotation.z = writhe * 0.2;
    rig.torsoGroup.rotation.x = -0.3;
    rig.rightLeg.rotation.x = -0.82;
    rig.rightKnee.rotation.x = 1.22;
    rig.leftLeg.rotation.x = -0.2;
    rig.leftKnee.rotation.x = 0.45;
    rig.leftArm.rotation.x = -1.05 + writhe * 0.1;
    rig.rightArm.rotation.x = -0.85;
    rig.leftElbow.rotation.x = -0.7;
    rig.rightElbow.rotation.x = -0.7;
    rig.headGroup.rotation.x = -0.35;
    return;
  }

  // 'protest'
  const wave = Math.sin(elapsed * 5.5 + seed);
  rig.torsoGroup.rotation.x = 0.14;
  rig.leftArm.rotation.x = -1.35 + wave * 0.24;
  rig.rightArm.rotation.x = -1.35 - wave * 0.24;
  rig.leftArm.rotation.z = -0.22;
  rig.rightArm.rotation.z = 0.22;
  rig.leftElbow.rotation.x = -0.55;
  rig.rightElbow.rotation.x = -0.55;
  rig.headGroup.rotation.y = wave * 0.18;
}

/**
 * Picks matching offender & victim 3D foul poses from any PitchIncident category & evidence.
 */
export function resolveIncidentPoseKinds(incident: PitchIncident): {
  offenderPose: SoccerPoseKind;
  victimPose: SoccerPoseKind;
} {
  const cat: IncidentCategory = incident.category;
  if (cat === 'simulation' || incident.evidence.isSimulationDive) {
    return { offenderPose: 'plead-innocent', victimPose: 'dive-flop' };
  }
  if (cat === 'tactical-foul') {
    return { offenderPose: 'shirt-pull', victimPose: 'pulled-back' };
  }
  if (cat === 'handball') {
    return {
      offenderPose: incident.evidence.handballUnnaturalArm
        ? 'handball-extended'
        : 'handball-tucked',
      victimPose: 'protest',
    };
  }
  if (cat === 'offside') {
    return { offenderPose: 'run', victimPose: 'offside-flag-arm' };
  }
  if (cat === 'dissent') {
    return { offenderPose: 'protest', victimPose: 'protest' };
  }
  return {
    offenderPose:
      incident.evidence.contactSeverity >= 84 ? 'two-foot-lunge' : 'slide-tackle',
    victimPose: 'tripped-fall',
  };
}
