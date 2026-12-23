import type {
  HookshotOutfitDef,
  HookshotOutfitTexture,
  HookshotWebSkinDef,
} from '../types/hookshot';

const patternCache = new Map<string, CanvasPattern | null>();

function buildTextureCanvas(
  texture: HookshotOutfitTexture,
  base: string,
  shade: string,
  accent: string
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 24;
  c.height = 24;
  const g = c.getContext('2d');
  if (!g) return c;

  g.fillStyle = base;
  g.fillRect(0, 0, 24, 24);

  switch (texture) {
    case 'herringbone': {
      // Woven diagonal twill fabric cross-hatch
      g.strokeStyle = shade;
      g.lineWidth = 2;
      for (let i = -24; i < 48; i += 6) {
        g.beginPath();
        g.moveTo(i, 0);
        g.lineTo(i + 12, 12);
        g.lineTo(i, 24);
        g.stroke();
      }
      g.strokeStyle = 'rgba(255,255,255,0.14)';
      g.lineWidth = 1;
      for (let i = -24; i < 48; i += 6) {
        g.beginPath();
        g.moveTo(i + 2, 0);
        g.lineTo(i + 14, 12);
        g.lineTo(i + 2, 24);
        g.stroke();
      }
      break;
    }
    case 'quilted': {
      // Diamond-stitched puffy puffer baffle pattern
      g.strokeStyle = shade;
      g.lineWidth = 1.6;
      for (let i = -24; i < 48; i += 12) {
        g.beginPath();
        g.moveTo(i, 0);
        g.lineTo(i + 24, 24);
        g.moveTo(i + 24, 0);
        g.lineTo(i, 24);
        g.stroke();
      }
      g.fillStyle = 'rgba(255,250,235,0.22)';
      g.beginPath();
      g.arc(6, 6, 3, 0, Math.PI * 2);
      g.arc(18, 18, 3, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = accent;
      g.beginPath();
      g.arc(12, 0, 1.3, 0, Math.PI * 2);
      g.arc(0, 12, 1.3, 0, Math.PI * 2);
      g.arc(12, 12, 1.3, 0, Math.PI * 2);
      g.fill();
      break;
    }
    case 'nautical-stripe': {
      // Crisp alternating Breton maritime knit stripes
      g.fillStyle = accent;
      g.fillRect(0, 4, 24, 5);
      g.fillRect(0, 16, 24, 5);
      g.fillStyle = 'rgba(0,0,0,0.16)';
      for (let x = 0; x < 24; x += 4) {
        g.fillRect(x, 0, 1, 24);
      }
      g.strokeStyle = shade;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(0, 9.5);
      g.lineTo(24, 9.5);
      g.moveTo(0, 21.5);
      g.lineTo(24, 21.5);
      g.stroke();
      break;
    }
    case 'airmail-chevron': {
      // Vintage airmail diagonal postal stripes
      g.fillStyle = accent;
      for (let i = -24; i < 48; i += 12) {
        g.beginPath();
        g.moveTo(i, 24);
        g.lineTo(i + 5, 24);
        g.lineTo(i + 29, 0);
        g.lineTo(i + 24, 0);
        g.closePath();
        g.fill();
      }
      g.fillStyle = '#1D4ED8';
      for (let i = -24; i < 48; i += 12) {
        g.beginPath();
        g.moveTo(i + 5, 24);
        g.lineTo(i + 7.5, 24);
        g.lineTo(i + 31.5, 0);
        g.lineTo(i + 29, 0);
        g.closePath();
        g.fill();
      }
      break;
    }
    case 'damask-gold': {
      // Ornate royal gold lattice brocade over velvet obsidian
      g.strokeStyle = accent;
      g.lineWidth = 1.4;
      g.globalAlpha = 0.72;
      for (let i = -24; i < 48; i += 12) {
        g.beginPath();
        g.moveTo(i, 0);
        g.lineTo(i + 24, 24);
        g.moveTo(i + 24, 0);
        g.lineTo(i, 24);
        g.stroke();
      }
      g.fillStyle = accent;
      g.globalAlpha = 0.9;
      const drawDiamond = (cx: number, cy: number, r: number) => {
        g.beginPath();
        g.moveTo(cx, cy - r);
        g.lineTo(cx + r, cy);
        g.lineTo(cx, cy + r);
        g.lineTo(cx - r, cy);
        g.closePath();
        g.fill();
      };
      drawDiamond(12, 12, 3.2);
      drawDiamond(0, 0, 2.4);
      drawDiamond(24, 0, 2.4);
      drawDiamond(0, 24, 2.4);
      drawDiamond(24, 24, 2.4);
      g.globalAlpha = 1;
      break;
    }
    case 'nordic-knit': {
      // Cozy Scandinavian wool sweater weave + geometric snowflakes
      g.fillStyle = accent;
      g.fillRect(0, 3, 24, 3);
      g.fillRect(0, 17, 24, 3);
      // Cross-stitch snowflake row
      g.strokeStyle = '#FFFFFF';
      g.lineWidth = 1.6;
      for (const cx of [6, 18]) {
        g.beginPath();
        g.moveTo(cx - 3.5, 11.5);
        g.lineTo(cx + 3.5, 11.5);
        g.moveTo(cx, 8);
        g.lineTo(cx, 15);
        g.moveTo(cx - 2.5, 9);
        g.lineTo(cx + 2.5, 14);
        g.moveTo(cx + 2.5, 9);
        g.lineTo(cx - 2.5, 14);
        g.stroke();
      }
      // Subtle wool yarn grain
      g.fillStyle = 'rgba(0,0,0,0.12)';
      for (let y = 0; y < 24; y += 3) {
        for (let x = (y % 2) * 2; x < 24; x += 4) {
          g.fillRect(x, y, 2, 1);
        }
      }
      break;
    }
    case 'carbon-hex': {
      // Interlocking dark carbon-fiber hex mesh + glowing cyan circuit traces
      g.fillStyle = shade;
      g.fillRect(0, 0, 24, 24);
      g.strokeStyle = '#334155';
      g.lineWidth = 1.2;
      const drawHex = (cx: number, cy: number, r: number) => {
        g.beginPath();
        for (let k = 0; k < 6; k++) {
          const ang = (Math.PI / 3) * k + Math.PI / 6;
          const hx = cx + Math.cos(ang) * r;
          const hy = cy + Math.sin(ang) * r;
          if (k === 0) g.moveTo(hx, hy);
          else g.lineTo(hx, hy);
        }
        g.closePath();
        g.stroke();
      };
      drawHex(6, 6, 5.5);
      drawHex(18, 6, 5.5);
      drawHex(12, 16, 5.5);
      drawHex(0, 16, 5.5);
      drawHex(24, 16, 5.5);
      // Glowing cyber trace lines
      g.strokeStyle = accent;
      g.lineWidth = 1.2;
      g.globalAlpha = 0.85;
      g.beginPath();
      g.moveTo(0, 11);
      g.lineTo(9, 11);
      g.lineTo(13, 15);
      g.lineTo(24, 15);
      g.stroke();
      g.fillStyle = accent;
      g.beginPath();
      g.arc(9, 11, 1.5, 0, Math.PI * 2);
      g.arc(13, 15, 1.5, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
      break;
    }
    case 'magma-cracks': {
      // Cracked volcanic basalt slabs with glowing orange-gold magma veins
      g.fillStyle = shade;
      g.fillRect(0, 0, 24, 24);
      g.fillStyle = base;
      g.fillRect(1, 1, 9, 10);
      g.fillRect(13, 1, 10, 8);
      g.fillRect(1, 14, 12, 9);
      g.fillRect(16, 11, 7, 12);

      // Glowing outer lava seam
      g.strokeStyle = accent;
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(0, 12);
      g.lineTo(11, 11);
      g.lineTo(15, 10);
      g.lineTo(24, 9);
      g.moveTo(11, 0);
      g.lineTo(11, 11);
      g.lineTo(14, 24);
      g.stroke();

      // Hot yellow core vein
      g.strokeStyle = '#FEF08A';
      g.lineWidth = 0.9;
      g.stroke();
      break;
    }
    case 'spider-web': {
      // Crimson woven spandex with crisp black spiderweb grid & curved rings
      g.fillStyle = base;
      g.fillRect(0, 0, 24, 24);
      g.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      g.lineWidth = 1;
      for (let x = 0; x < 24; x += 6) {
        g.beginPath();
        g.moveTo(x + 3, 0);
        g.lineTo(x + 3, 24);
        g.stroke();
      }
      g.strokeStyle = '#0F172A';
      g.lineWidth = 1.25;
      // Vertical & diagonal web spokes
      for (const x of [0, 12, 24]) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, 24);
        g.stroke();
      }
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(24, 24);
      g.moveTo(24, 0);
      g.lineTo(0, 24);
      g.stroke();
      // Scalloped horizontal web rings
      g.lineWidth = 1.1;
      for (const y of [6, 18]) {
        g.beginPath();
        g.moveTo(0, y);
        g.quadraticCurveTo(6, y + 3, 12, y);
        g.quadraticCurveTo(18, y + 3, 24, y);
        g.stroke();
      }
      break;
    }
  }

  return c;
}

export function getOutfitTexturePattern(
  ctx: CanvasRenderingContext2D,
  outfit: HookshotOutfitDef
): CanvasPattern | null {
  const key = `${outfit.id}:${outfit.texture}`;
  if (patternCache.has(key)) {
    return patternCache.get(key) ?? null;
  }
  const tile = buildTextureCanvas(
    outfit.texture,
    outfit.jacket,
    outfit.jacketShade,
    outfit.accent
  );
  const pattern = ctx.createPattern(tile, 'repeat');
  patternCache.set(key, pattern);
  return pattern;
}

export function drawCourierOutfitBody(
  ctx: CanvasRenderingContext2D,
  outfit: HookshotOutfitDef,
  options: {
    stride: number;
    grounded: boolean;
    hooked: boolean;
    clockTime: number;
    boostGlow?: number;
  }
): void {
  const { stride, grounded, hooked, clockTime, boostGlow = 0 } = options;

  // Legs animation
  ctx.strokeStyle = '#1C1917';
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-3, -15);
  ctx.lineTo(-3 - stride, -2);
  ctx.moveTo(3, -15);
  ctx.lineTo(3 + stride, grounded ? -2 : -7);
  ctx.stroke();

  ctx.strokeStyle =
    outfit.accessory === 'cyber-visor'
      ? '#0F172A'
      : outfit.accessory === 'magma-horns'
        ? '#292524'
        : outfit.accessory === 'spider-mask'
          ? '#1D4ED8'
          : '#334155';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Accent boots trim
  ctx.fillStyle = outfit.accessory === 'spider-mask' ? '#DC2626' : outfit.accent;
  ctx.beginPath();
  ctx.arc(-3 - stride, -2, outfit.accessory === 'spider-mask' ? 2.5 : 2.1, 0, Math.PI * 2);
  ctx.arc(3 + stride, grounded ? -2 : -7, outfit.accessory === 'spider-mask' ? 2.5 : 2.1, 0, Math.PI * 2);
  ctx.fill();

  // Messenger satchel / Cyber thruster pack / Spider web-cartridge belt
  ctx.strokeStyle = '#1C1917';
  ctx.lineWidth = 2;
  if (outfit.accessory === 'cyber-visor') {
    // Sleek cyber thruster pack
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.roundRect(-15, -26, 10, 14, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = outfit.accent;
    ctx.fillRect(-13, -23, 3, 7);
    if (!grounded) {
      ctx.fillStyle = 'rgba(34,211,238,0.85)';
      ctx.beginPath();
      ctx.moveTo(-14, -12);
      ctx.lineTo(-7, -12);
      ctx.lineTo(-10.5, -4 - Math.sin(clockTime * 40) * 2.5);
      ctx.closePath();
      ctx.fill();
    }
  } else if (outfit.accessory === 'spider-mask') {
    // Compact cobalt web-cartridge utility pack
    ctx.fillStyle = '#1D4ED8';
    ctx.beginPath();
    ctx.roundRect(-13, -20, 8, 9, 2.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(-11.5, -17.5, 2.5, 4);
  } else {
    ctx.fillStyle = outfit.satchel;
    ctx.beginPath();
    ctx.roundRect(-14, -22, 13, 12, 3);
    ctx.fill();
    ctx.stroke();
    // Satchel buckle / wax seal detail
    ctx.fillStyle = outfit.accent;
    ctx.fillRect(-10, -17, 4, 3);
  }

  // Torso filled with REAL procedural CanvasPattern texture!
  const texPattern = getOutfitTexturePattern(ctx, outfit);
  ctx.fillStyle = texPattern ?? outfit.jacket;
  ctx.beginPath();
  ctx.roundRect(-9.5, -30, 19, 18.5, 5);
  ctx.fill();
  ctx.strokeStyle = '#1C1917';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Material collar / pauldrons overlay
  if (outfit.accessory === 'beanie') {
    // Fuzzy white fur collar
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.roundRect(-9, -31, 18, 5, 3);
    ctx.fill();
    ctx.stroke();
  } else if (outfit.accessory === 'magma-horns') {
    // Forged volcanic shoulder pauldron
    ctx.fillStyle = '#1C1917';
    ctx.beginPath();
    ctx.roundRect(-11, -31, 9, 7, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FB923C';
    ctx.fillRect(-9, -29, 5, 2);
  } else if (outfit.accessory === 'crown') {
    // Royal gold shoulder trim
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(-9, -30, 18, 3);
    ctx.fillRect(-1.5, -27, 3, 15);
  } else if (outfit.accessory === 'captain-cap') {
    // Brass anchor badge on chest
    ctx.fillStyle = '#FCD34D';
    ctx.beginPath();
    ctx.arc(3, -21, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (outfit.accessory === 'spider-mask') {
    // Cobalt waist & side suit paneling + crisp black spider chest emblem
    ctx.fillStyle = '#1D4ED8';
    ctx.beginPath();
    ctx.roundRect(-8.8, -16.5, 17.6, 4.5, 2);
    ctx.fill();
    ctx.fillRect(-8.8, -28, 3.2, 13);

    // Chest spider emblem
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.ellipse(2, -22.5, 2.1, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    // Left spider legs
    ctx.moveTo(0.8, -23.5);
    ctx.lineTo(-2.5, -26.5);
    ctx.moveTo(0.5, -22.2);
    ctx.lineTo(-2.8, -22.5);
    ctx.moveTo(0.8, -21);
    ctx.lineTo(-2.3, -18.5);
    // Right spider legs
    ctx.moveTo(3.2, -23.5);
    ctx.lineTo(6.5, -26.5);
    ctx.moveTo(3.5, -22.2);
    ctx.lineTo(6.8, -22.5);
    ctx.moveTo(3.2, -21);
    ctx.lineTo(6.3, -18.5);
    ctx.stroke();
  }

  // Reach arm toward anchor if hooked
  if (hooked) {
    ctx.strokeStyle = '#1C1917';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(4, -25);
    ctx.lineTo(14, -34);
    ctx.stroke();
    ctx.strokeStyle = texPattern ?? outfit.jacket;
    ctx.lineWidth = 2.8;
    ctx.stroke();
  }

  // Head
  ctx.fillStyle = outfit.skinTone ?? '#F5CBA7';
  ctx.strokeStyle = '#1C1917';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(1, -36, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Hair & Distinct Headgear Accessories
  switch (outfit.accessory) {
    case 'classic': {
      ctx.fillStyle = outfit.hairColor ?? '#451A03';
      ctx.beginPath();
      ctx.arc(-1, -38.5, 7.6, Math.PI * 0.9, Math.PI * 2.05);
      ctx.lineTo(-10, -34);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#1C1917';
      ctx.beginPath();
      ctx.arc(4.5, -36, 1.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'goggles': {
      // Hair + brass aviator goggles resting on forehead
      ctx.fillStyle = '#451A03';
      ctx.beginPath();
      ctx.arc(-1, -38.5, 7.6, Math.PI * 0.9, Math.PI * 2.05);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#1C1917';
      ctx.fillRect(-5, -41.5, 13, 3.2);
      ctx.fillStyle = '#38BDF8';
      ctx.strokeStyle = '#FCD34D';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(5, -40, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1C1917';
      ctx.beginPath();
      ctx.arc(4.5, -35.8, 1.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'captain-cap': {
      // Peaked maritime captain cap with brim & gold emblem
      ctx.fillStyle = '#1E3A8A';
      ctx.strokeStyle = '#1C1917';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-7, -45, 16, 6.5, [5, 5, 1, 1]);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-7, -42.5, 16, 2.2);
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.roundRect(1, -39.5, 10, 2.8, 1.5);
      ctx.fill();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(4.5, -42.5, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1C1917';
      ctx.beginPath();
      ctx.arc(4.5, -35.8, 1.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'pilot-helmet': {
      // Vintage leather airmail aviator helmet with white wing trim
      ctx.fillStyle = '#7C2D12';
      ctx.strokeStyle = '#1C1917';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0.5, -37.5, 8.2, Math.PI * 0.78, Math.PI * 2.12);
      ctx.lineTo(3, -34);
      ctx.lineTo(-7, -33);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Wing emblem
      ctx.fillStyle = '#FFF1F2';
      ctx.beginPath();
      ctx.moveTo(-4, -41);
      ctx.lineTo(-10, -43.5);
      ctx.lineTo(-5, -38.5);
      ctx.closePath();
      ctx.fill();
      // Glass lens
      ctx.fillStyle = '#FDE68A';
      ctx.strokeStyle = '#1C1917';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(4.5, -39.5, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1C1917';
      ctx.beginPath();
      ctx.arc(4.5, -35.8, 1.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'beanie': {
      // Cozy knit Nordic beanie with fluffy pom-pom
      ctx.fillStyle = '#E0F2FE';
      ctx.strokeStyle = '#1C1917';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0.5, -39, 8, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#3B82A6';
      ctx.fillRect(-7.5, -40.5, 16, 3.5);
      ctx.strokeRect(-7.5, -40.5, 16, 3.5);
      // Pom-pom
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-1, -48, 3.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1C1917';
      ctx.beginPath();
      ctx.arc(4.5, -35.5, 1.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'crown': {
      // Dark hair + golden spiked royal crown
      ctx.fillStyle = '#1C1917';
      ctx.beginPath();
      ctx.arc(-1, -38.5, 7.6, Math.PI * 0.9, Math.PI * 2.05);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-5.5, -41);
      ctx.lineTo(-6, -49);
      ctx.lineTo(-1.5, -44);
      ctx.lineTo(1.5, -50);
      ctx.lineTo(4.5, -44);
      ctx.lineTo(8, -48.5);
      ctx.lineTo(7, -41);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1C1917';
      ctx.beginPath();
      ctx.arc(4.5, -35.8, 1.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'cyber-visor': {
      // Sleek matte cyber helmet + glowing neon cyan visor
      ctx.fillStyle = '#0F172A';
      ctx.strokeStyle = '#1C1917';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0.5, -37.2, 8.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#22D3EE';
      ctx.beginPath();
      ctx.roundRect(1, -39, 8.2, 4.4, 2);
      ctx.fill();
      ctx.fillStyle = '#ECFEFF';
      ctx.fillRect(2.5, -38.2, 4.5, 1.3);
      break;
    }
    case 'magma-horns': {
      // Forged obsidian helm + curved lava horns + glowing ember eyes
      ctx.fillStyle = '#1C1917';
      ctx.strokeStyle = '#0C0A09';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0.5, -37, 8.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Horns
      ctx.fillStyle = '#FB923C';
      ctx.beginPath();
      ctx.moveTo(-4, -43);
      ctx.lineTo(-9, -51);
      ctx.lineTo(0, -44.5);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(4, -43);
      ctx.lineTo(10, -50);
      ctx.lineTo(6.5, -42);
      ctx.closePath();
      ctx.fill();
      // Glowing ember visor eye
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.roundRect(2, -37.8, 6.2, 2.8, 1);
      ctx.fill();
      break;
    }
    case 'spider-mask': {
      // Full crimson Spider-Man mask with black web lines & iconic white eye lenses
      ctx.fillStyle = '#DC2626';
      ctx.strokeStyle = '#1C1917';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.arc(1, -36, 7.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Subtle web mesh clipped to mask sphere
      ctx.save();
      ctx.beginPath();
      ctx.arc(1, -36, 7.2, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 0.95;
      const cx = 3;
      const cy = -35.8;
      for (const ang of [-2.4, -1.7, -1.0, -0.3, 0.55, 1.35, 2.25]) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(ang) * 11, cy + Math.sin(ang) * 11);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, 4.4, Math.PI * 0.75, Math.PI * 2.15);
      ctx.stroke();
      ctx.restore();

      // Expressive sharp white Spider-Man eye lens with bold black frame
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(1.2, -35.5);
      ctx.quadraticCurveTo(3.8, -38.8, 7.8, -39.4);
      ctx.quadraticCurveTo(8.1, -35.2, 5.4, -34.0);
      ctx.quadraticCurveTo(2.8, -33.7, 1.2, -35.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
  }

  // Subtle boost aura
  if (boostGlow > 0) {
    ctx.strokeStyle = `rgba(254, 240, 138, ${boostGlow * 2.2})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, -22, 19, 25, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

export function drawHookWebStrand(
  ctx: CanvasRenderingContext2D,
  webSkin: HookshotWebSkinDef,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  clockTime: number,
  flashAlpha = 0
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (webSkin.id) {
    case 'hemp-braid': {
      // Classic ink-outlined twisted braided hemp rope
      ctx.strokeStyle = '#1C1917';
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = webSkin.primary;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Diagonal rope braid notches
      ctx.strokeStyle = webSkin.secondary;
      ctx.lineWidth = 1.6;
      const step = 12;
      for (let d = 6; d < len - 6; d += step) {
        const px = x1 + ux * d;
        const py = y1 + uy * d;
        ctx.beginPath();
        ctx.moveTo(px - ux * 2 + nx * 2.2, py - uy * 2 + ny * 2.2);
        ctx.lineTo(px + ux * 2 - nx * 2.2, py + uy * 2 - ny * 2.2);
        ctx.stroke();
      }
      break;
    }

    case 'spider-silk': {
      // Interwoven white spider silk double-helix + radial anchor web splat!
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Center tight silk core
      ctx.strokeStyle = webSkin.primary;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Criss-crossing silk helix strands
      const segs = Math.max(6, Math.floor(len / 14));
      for (const phase of [0, Math.PI]) {
        ctx.strokeStyle = phase === 0 ? '#FFFFFF' : webSkin.secondary;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        for (let i = 0; i <= segs; i++) {
          const t = i / segs;
          const amp = Math.sin(t * Math.PI) * 5.2;
          const wave = Math.sin(t * segs * 0.9 + phase) * amp;
          const px = x1 + dx * t + nx * wave;
          const py = y1 + dy * t + ny * wave;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }

      // Small radial spiderweb anchor splat
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.2;
      for (let k = 0; k < 6; k++) {
        const ang = (Math.PI * 2 * k) / 6 + 0.3;
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 + Math.cos(ang) * 18, y2 + Math.sin(ang) * 18);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(x2, y2, 11, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'iron-chain': {
      // Real interlocking steel & gold chain links!
      const linkStep = 13;
      const count = Math.max(2, Math.floor(len / linkStep));
      const angle = Math.atan2(dy, dx);
      for (let i = 0; i < count; i++) {
        const d = (i + 0.5) * (len / count);
        const px = x1 + ux * d;
        const py = y1 + uy * d;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle);
        if (i % 2 === 0) {
          // Flat oval link
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 5.4;
          ctx.beginPath();
          ctx.ellipse(0, 0, 6.2, 3.2, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = i % 4 === 0 ? '#FCD34D' : webSkin.primary;
          ctx.lineWidth = 2.4;
          ctx.stroke();
        } else {
          // Edge-on link
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(-5.5, 0);
          ctx.lineTo(5.5, 0);
          ctx.stroke();
          ctx.strokeStyle = webSkin.secondary;
          ctx.lineWidth = 2.6;
          ctx.stroke();
        }
        ctx.restore();
      }
      break;
    }

    case 'jungle-vine': {
      // Organic wavy braided vine with protruding emerald leaves & thorns
      const segs = Math.max(8, Math.floor(len / 16));
      ctx.strokeStyle = webSkin.secondary;
      ctx.lineWidth = 6.2;
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const wave = Math.sin(t * segs * 0.85) * 3.8 * Math.sin(t * Math.PI);
        const px = x1 + dx * t + nx * wave;
        const py = y1 + dy * t + ny * wave;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      ctx.strokeStyle = webSkin.primary;
      ctx.lineWidth = 3.2;
      ctx.stroke();

      // Leaves alternating along vine
      const leafStep = 26;
      const angle = Math.atan2(dy, dx);
      for (let d = 18; d < len - 14; d += leafStep) {
        const idx = Math.round(d / leafStep);
        const side = idx % 2 === 0 ? 1 : -1;
        const px = x1 + ux * d;
        const py = y1 + uy * d;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle + side * 0.85);
        ctx.fillStyle = idx % 3 === 0 ? '#4ADE80' : '#22C55E';
        ctx.strokeStyle = '#14532D';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(5, 0, 5.5, 2.7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'frost-crystal': {
      // Translucent icicle tether with diamond frost shards jutting along strand
      ctx.strokeStyle = 'rgba(2, 132, 199, 0.55)';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = webSkin.primary;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      const shardStep = 24;
      const angle = Math.atan2(dy, dx);
      for (let d = 16; d < len - 14; d += shardStep) {
        const px = x1 + ux * d;
        const py = y1 + uy * d;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle);
        ctx.fillStyle = '#E0F2FE';
        ctx.strokeStyle = '#0284C7';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(0, -6.5);
        ctx.lineTo(4.2, 0);
        ctx.lineTo(0, 6.5);
        ctx.lineTo(-4.2, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'lightning-arc': {
      // Animated crackling jagged plasma lightning bolt with outer glow!
      const segs = Math.max(8, Math.floor(len / 18));
      const pts: { x: number; y: number }[] = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        if (i === 0 || i === segs) {
          pts.push({ x: x1 + dx * t, y: y1 + dy * t });
        } else {
          const jitter =
            Math.sin(clockTime * 34 + i * 2.7) * 8.5 + Math.cos(clockTime * 21 - i * 4.1) * 4.5;
          pts.push({ x: x1 + dx * t + nx * jitter, y: y1 + dy * t + ny * jitter });
        }
      }

      // Outer electric glow
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 9;
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      // Secondary cyan bolt
      ctx.strokeStyle = webSkin.secondary;
      ctx.lineWidth = 4;
      ctx.stroke();

      // Crisp white plasma core
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Little branching spark fork near midpoint
      const mid = pts[Math.floor(pts.length * 0.55)];
      if (mid) {
        const forkDir = Math.sin(clockTime * 28) > 0 ? 1 : -1;
        ctx.strokeStyle = 'rgba(224,242,254,0.85)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(mid.x, mid.y);
        ctx.lineTo(mid.x + nx * forkDir * 14 + ux * 8, mid.y + ny * forkDir * 14 + uy * 8);
        ctx.stroke();
      }
      break;
    }

    case 'cyber-laser': {
      // Glowing neon energy tether with sliding directional data chevrons!
      ctx.strokeStyle = 'rgba(236, 72, 153, 0.42)';
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = webSkin.primary;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = '#ECFEFF';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Animated sliding energy chevrons
      const chevStep = 26;
      const offset = (clockTime * 110) % chevStep;
      const angle = Math.atan2(dy, dx);
      ctx.strokeStyle = '#F472B6';
      ctx.lineWidth = 2;
      for (let d = offset; d < len - 8; d += chevStep) {
        if (d < 8) continue;
        const px = x1 + ux * d;
        const py = y1 + uy * d;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(-4, -5);
        ctx.lineTo(3, 0);
        ctx.lineTo(-4, 5);
        ctx.stroke();
        ctx.restore();
      }
      break;
    }
  }

  // Latch ring burst flash when hooking
  if (flashAlpha > 0) {
    const r = (1 - flashAlpha) * 34 + 12;
    ctx.strokeStyle = webSkin.glow;
    ctx.globalAlpha = flashAlpha;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x2, y2, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}
