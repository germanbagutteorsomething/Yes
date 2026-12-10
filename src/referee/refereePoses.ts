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
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Applies articulated 3D poses (hips, knees, torso tilt, head turn, arm gestures)
 * identically across the live 3D pitch and the 3D VAR replay monitor.
 */
export function applySoccerPose(rig: RefActorRig, input: PoseInput): void {
  const { kind, tImpact, strideSpeed, elapsed, seed } = input;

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

  if (kind === 'run') {
    const amp = Math.min(0.75, strideSpeed * 0.065);
    const phase = elapsed * 11 + seed;
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    rig.bodyPivot.position.y = Math.abs(s) * amp * 0.08;
    rig.torsoGroup.rotation.x = amp * 0.24;
    rig.leftLeg.rotation.x = s * amp;
    rig.rightLeg.rotation.x = -s * amp;
    rig.leftKnee.rotation.x = Math.max(0, -c) * amp * 1.15;
    rig.rightKnee.rotation.x = Math.max(0, c) * amp * 1.15;
    rig.leftArm.rotation.x = -s * amp * 0.85;
    rig.rightArm.rotation.x = s * amp * 0.85;
    rig.leftArm.rotation.z = -0.1;
    rig.rightArm.rotation.z = 0.1;
    return;
  }

  if (kind === 'slide-tackle' || kind === 'two-foot-lunge') {
    // Drop into low horizontal slide at -0.45 .. +0.35, then scramble up pleading!
    const enter = smoothstep(-0.48, -0.1, tImpact);
    const exit = smoothstep(0.45, 0.92, tImpact);
    const slideAmt = enter * (1 - exit);

    if (slideAmt > 0.05) {
      rig.bodyPivot.position.y = 0.3 * slideAmt;
      rig.bodyPivot.rotation.x = -1.28 * slideAmt;
      rig.torsoGroup.rotation.x = 0.28 * slideAmt;
      rig.headGroup.rotation.x = 0.45 * slideAmt;
      rig.leftArm.rotation.z = -1.1 * slideAmt;
      rig.rightArm.rotation.z = 1.1 * slideAmt;
      rig.leftArm.rotation.x = 0.35 * slideAmt;
      rig.rightArm.rotation.x = -0.45 * slideAmt;

      if (kind === 'two-foot-lunge') {
        // Reckless studs-up two-footed extension
        rig.rightLeg.rotation.x = -1.15 * slideAmt;
        rig.leftLeg.rotation.x = -1.05 * slideAmt;
        rig.rightKnee.rotation.x = 0.06;
        rig.leftKnee.rotation.x = 0.08;
      } else {
        // Classic single-leg leading slide with tucked trailing knee
        rig.rightLeg.rotation.x = -1.18 * slideAmt;
        rig.rightKnee.rotation.x = 0.08;
        rig.leftLeg.rotation.x = 0.42 * slideAmt;
        rig.leftKnee.rotation.x = 1.35 * slideAmt;
      }
    } else if (tImpact > 0.45) {
      // Popped back up, protesting innocence ("Got the ball ref!")
      const p = smoothstep(0.45, 0.85, tImpact);
      rig.torsoGroup.rotation.x = 0.14 * p;
      rig.leftArm.rotation.x = -1.25 * p;
      rig.rightArm.rotation.x = -1.25 * p;
      rig.leftArm.rotation.z = -0.65 * p;
      rig.rightArm.rotation.z = 0.65 * p;
      rig.headGroup.rotation.y = Math.sin(elapsed * 9 + seed) * 0.26 * p;
    } else {
      // Pre-slide sprint approach
      const s = Math.sin(elapsed * 14 + seed);
      rig.torsoGroup.rotation.x = 0.28;
      rig.leftLeg.rotation.x = s * 0.65;
      rig.rightLeg.rotation.x = -s * 0.65;
      rig.leftKnee.rotation.x = 0.45;
      rig.rightKnee.rotation.x = 0.45;
      rig.leftArm.rotation.x = -s * 0.6;
      rig.rightArm.rotation.x = s * 0.6;
    }
    return;
  }

  if (kind === 'tripped-fall') {
    if (tImpact < -0.05) {
      const s = Math.sin(elapsed * 13 + seed);
      rig.torsoGroup.rotation.x = 0.24;
      rig.leftLeg.rotation.x = s * 0.62;
      rig.rightLeg.rotation.x = -s * 0.62;
      rig.leftKnee.rotation.x = 0.35;
      rig.rightKnee.rotation.x = 0.35;
      rig.leftArm.rotation.x = -s * 0.55;
      rig.rightArm.rotation.x = s * 0.55;
    } else {
      // 0.0..0.38: knocked off feet mid-air tumble -> 0.38..1.0: rolling/clutching leg on turf
      const airU = clamp(tImpact / 0.38, 0, 1);
      const landU = smoothstep(0.28, 0.55, tImpact);
      const arcY = tImpact < 0.42 ? Math.sin(airU * Math.PI) * 0.62 : 0;
      rig.bodyPivot.position.y = 0.24 * landU + arcY;
      rig.bodyPivot.rotation.x = 1.46 * smoothstep(0, 0.35, tImpact);
      rig.bodyPivot.rotation.z = Math.sin(tImpact * 4.5) * 0.32 * landU;

      // Arms curl down toward shin or flail mid-air
      if (tImpact < 0.35) {
        rig.leftArm.rotation.z = -1.2;
        rig.rightArm.rotation.z = 1.2;
        rig.leftArm.rotation.x = -0.9;
        rig.rightArm.rotation.x = -0.7;
        rig.leftLeg.rotation.x = -0.7;
        rig.rightLeg.rotation.x = 0.5;
      } else {
        // Sitting/lying clutching shin and appealing to ref
        const writhe = Math.sin(elapsed * 7 + seed);
        rig.torsoGroup.rotation.x = -0.35 + writhe * 0.1;
        rig.rightLeg.rotation.x = -0.85;
        rig.rightKnee.rotation.x = 1.25;
        rig.leftLeg.rotation.x = -0.25;
        rig.leftKnee.rotation.x = 0.4;
        rig.leftArm.rotation.x = -1.2 + writhe * 0.15;
        rig.rightArm.rotation.x = -0.9;
        rig.headGroup.rotation.x = -0.35;
      }
    }
    return;
  }

  if (kind === 'dive-flop') {
    if (tImpact < -0.08) {
      const s = Math.sin(elapsed * 13 + seed);
      rig.torsoGroup.rotation.x = 0.24;
      rig.leftLeg.rotation.x = s * 0.6;
      rig.rightLeg.rotation.x = -s * 0.6;
      rig.leftArm.rotation.x = -s * 0.55;
      rig.rightArm.rotation.x = s * 0.55;
    } else {
      // Dramatic theatrical swan dive: launch up with back arched & arms wide -> flop chest-down -> peek up at Ref!
      const leap = tImpact < 0.35 ? Math.sin(clamp(tImpact / 0.35, 0, 1) * Math.PI) * 0.72 : 0;
      const flop = smoothstep(0.0, 0.38, tImpact);
      rig.bodyPivot.position.y = 0.22 * flop + leap;
      rig.bodyPivot.rotation.x = 1.48 * flop;
      rig.torsoGroup.rotation.x = tImpact < 0.35 ? -0.45 : 0.08;
      rig.leftArm.rotation.z = -1.35 * (1 - 0.3 * smoothstep(0.45, 0.9, tImpact));
      rig.rightArm.rotation.z = 1.35 * (1 - 0.3 * smoothstep(0.45, 0.9, tImpact));
      rig.leftArm.rotation.x = -1.1;
      rig.rightArm.rotation.x = -1.1;
      rig.leftKnee.rotation.x = 0.95;
      rig.rightKnee.rotation.x = 0.95;
      // Peek head up at referee after hitting the grass
      if (tImpact > 0.4) {
        rig.headGroup.rotation.x = -0.65;
        rig.headGroup.rotation.y = Math.sin(elapsed * 3) * 0.25;
      }
    }
    return;
  }

  if (kind === 'shirt-pull') {
    const grab = smoothstep(-0.25, 0.1, tImpact) * (1 - smoothstep(0.45, 0.85, tImpact));
    if (grab > 0.05) {
      rig.torsoGroup.rotation.x = 0.42 * grab;
      rig.leftArm.rotation.x = -1.55 * grab;
      rig.rightArm.rotation.x = -1.65 * grab;
      rig.leftArm.rotation.z = 0.22 * grab;
      rig.rightArm.rotation.z = -0.22 * grab;
      rig.leftLeg.rotation.x = -0.45 * grab;
      rig.rightLeg.rotation.x = 0.55 * grab;
      rig.rightKnee.rotation.x = 0.65 * grab;
    } else {
      const s = Math.sin(elapsed * 12 + seed);
      rig.torsoGroup.rotation.x = 0.22;
      rig.leftLeg.rotation.x = s * 0.5;
      rig.rightLeg.rotation.x = -s * 0.5;
      rig.leftArm.rotation.x = -1.1;
      rig.rightArm.rotation.x = -1.1;
    }
    return;
  }

  if (kind === 'pulled-back') {
    if (tImpact < -0.05) {
      const s = Math.sin(elapsed * 13 + seed);
      rig.torsoGroup.rotation.x = 0.26;
      rig.leftLeg.rotation.x = s * 0.6;
      rig.rightLeg.rotation.x = -s * 0.6;
    } else {
      // Yanked violently backward onto back/seat
      const yank = smoothstep(-0.02, 0.35, tImpact);
      rig.bodyPivot.position.y = 0.34 * yank;
      rig.bodyPivot.rotation.x = -1.15 * yank;
      rig.torsoGroup.rotation.x = -0.25 * yank;
      rig.leftArm.rotation.x = -2.1 * yank;
      rig.rightArm.rotation.x = -2.0 * yank;
      rig.leftArm.rotation.z = -0.6 * yank;
      rig.rightArm.rotation.z = 0.6 * yank;
      rig.leftLeg.rotation.x = -0.55 * yank;
      rig.rightLeg.rotation.x = -0.35 * yank;
      rig.leftKnee.rotation.x = 0.85 * yank;
    }
    return;
  }

  if (kind === 'handball-extended' || kind === 'handball-tucked') {
    const jump = Math.sin(clamp((tImpact + 0.3) / 0.6, 0, 1) * Math.PI) * 0.36;
    rig.bodyPivot.position.y = Math.max(0, jump);
    rig.torsoGroup.rotation.y = 0.38;
    if (kind === 'handball-extended') {
      // Unnatural extended arm silhouette clearly visible in 3D & VAR
      rig.rightArm.rotation.z = 1.48;
      rig.rightArm.rotation.x = -0.32;
      rig.leftArm.rotation.z = -0.75;
      rig.leftArm.rotation.x = -0.25;
    } else {
      // Arms tucked defensively across ribs
      rig.leftArm.rotation.z = 0.28;
      rig.rightArm.rotation.z = -0.28;
      rig.leftArm.rotation.x = -0.72;
      rig.rightArm.rotation.x = -0.72;
    }
    return;
  }

  if (kind === 'offside-flag-arm') {
    // Defender halts and shoots right arm vertically calling offside
    rig.rightArm.rotation.x = -2.95;
    rig.rightArm.rotation.z = 0.14;
    rig.leftArm.rotation.x = -0.45;
    rig.headGroup.rotation.y = Math.sin(elapsed * 5 + seed) * 0.22;
    return;
  }

  if (kind === 'plead-innocent') {
    rig.torsoGroup.rotation.x = 0.14;
    rig.leftArm.rotation.x = -1.42 + Math.sin(elapsed * 7 + seed) * 0.18;
    rig.rightArm.rotation.x = -1.42 - Math.sin(elapsed * 7 + seed) * 0.18;
    rig.leftArm.rotation.z = -0.7;
    rig.rightArm.rotation.z = 0.7;
    rig.headGroup.rotation.y = Math.sin(elapsed * 10 + seed) * 0.28;
    return;
  }

  if (kind === 'injured-down') {
    const writhe = Math.sin(elapsed * 5.2 + seed);
    rig.bodyPivot.position.y = 0.24;
    rig.bodyPivot.rotation.x = 1.38;
    rig.bodyPivot.rotation.z = writhe * 0.25;
    rig.torsoGroup.rotation.x = -0.35;
    rig.rightLeg.rotation.x = -0.82;
    rig.rightKnee.rotation.x = 1.25;
    rig.leftLeg.rotation.x = -0.2;
    rig.leftKnee.rotation.x = 0.45;
    rig.leftArm.rotation.x = -1.25 + writhe * 0.14;
    rig.rightArm.rotation.x = -0.95;
    rig.headGroup.rotation.x = -0.38;
    return;
  }

  // 'protest'
  const wave = Math.sin(elapsed * 9 + seed);
  rig.torsoGroup.rotation.x = 0.18;
  rig.leftArm.rotation.x = -1.65 + wave * 0.35;
  rig.rightArm.rotation.x = -1.65 - wave * 0.35;
  rig.leftArm.rotation.z = -0.25;
  rig.rightArm.rotation.z = 0.25;
  rig.headGroup.rotation.y = wave * 0.22;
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
  // 'tackle' or 'penalty-box'
  return {
    offenderPose:
      incident.evidence.contactSeverity >= 84 ? 'two-foot-lunge' : 'slide-tackle',
    victimPose: 'tripped-fall',
  };
}
