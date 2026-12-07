import React, { useEffect, useRef } from 'react';
import { BRAWL_FIGHTERS_BY_ID, getFighterPaletteColors } from '../data/brawlData';
import type { BrawlFighterId } from '../types/brawl';

interface BrawlFighterSpriteBadgeProps {
  fighterId: BrawlFighterId;
  paletteId?: string;
  size?: number;
}

export const BrawlFighterSpriteBadge: React.FC<BrawlFighterSpriteBadgeProps> = ({
  fighterId,
  paletteId,
  size = 64,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const def = BRAWL_FIGHTERS_BY_ID[fighterId];
    const pal = getFighterPaletteColors(fighterId, paletteId);
    const PX = 2;
    let rafId = 0;
    const start = performance.now();

    const pRect = (gx: number, gy: number, gw: number, gh: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(gx * PX, gy * PX, gw * PX, gh * PX);
    };

    const draw = (now: number) => {
      const t = (now - start) / 1000;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;

      ctx.save();
      ctx.translate(Math.round(canvas.width * 0.48), Math.round(canvas.height * 0.84));

      const isTitan = fighterId === 'titan';
      const bob = Math.floor(t * 3) % 2 === 0 ? 0 : -1;
      const pri = pal.primaryColor;
      const sec = pal.secondaryColor;
      const acc = pal.accentColor;
      const outline = '#09090B';

      // Ground pixel shadow
      pRect(isTitan ? -7 : -5, 0, isTitan ? 14 : 10, 1, 'rgba(9,9,11,0.45)');

      // Cape / Scarf
      if (['kaze', 'vanguard', 'pyra', 'cryo', 'echo'].includes(fighterId)) {
        const wave = Math.round(Math.sin(t * 4));
        const trailCol = fighterId === 'pyra' ? '#EA580C' : acc;
        pRect(-5, -13 + bob, 3, 2, outline);
        pRect(-9, -11 + bob + wave, 4, 2, trailCol);
        pRect(-7, -12 + bob + wave, 3, 2, pri);
      }

      // Boots & Legs
      const legW = isTitan ? 3 : 2;
      pRect(-3, -6, legW + 1, 6, outline);
      pRect(-2, -6, legW, 4, sec);
      pRect(-2, -2, legW, 2, pri);
      pRect(1, -6, legW + 1, 6, outline);
      pRect(2, -6, legW, 4, sec);
      pRect(2, -2, legW, 2, pri);

      // Torso
      const torsoW = isTitan ? 12 : 9;
      const torsoX = isTitan ? -6 : -4;
      const torsoTop = isTitan ? -16 : -14;
      pRect(torsoX - 1, torsoTop + bob - 1, torsoW + 2, 10, outline);
      pRect(torsoX, torsoTop + bob, torsoW, 8, sec);
      pRect(torsoX + 2, torsoTop + 2 + bob, torsoW - 4, 4, pri);
      pRect(torsoX + 3, torsoTop + 3 + bob, 2, 2, acc);

      // Head / Helmet
      const headTop = isTitan ? -23 : -21;
      const headW = isTitan ? 10 : 8;
      const headX = isTitan ? -5 : -4;
      pRect(headX - 1, headTop + bob - 1, headW + 2, 9, outline);
      pRect(headX, headTop + bob, headW, 7, pri);

      if (fighterId === 'vanguard') {
        pRect(-2, headTop - 3 + bob, 4, 3, acc);
        pRect(-4, headTop - 2 + bob, 2, 2, acc);
      } else if (fighterId === 'volt') {
        pRect(-4, headTop - 3 + bob, 2, 3, acc);
        pRect(-1, headTop - 4 + bob, 2, 4, acc);
        pRect(2, headTop - 3 + bob, 2, 3, acc);
      } else if (fighterId === 'kaze') {
        pRect(headX, headTop + 1 + bob, headW, 2, sec);
        pRect(headX - 3, headTop + 1 + bob, 3, 1, acc);
      } else if (fighterId === 'titan') {
        pRect(headX - 2, headTop - 2 + bob, 2, 3, acc);
        pRect(headX + headW, headTop - 2 + bob, 2, 3, acc);
      } else if (fighterId === 'pyra') {
        const flicker = Math.floor(t * 8) % 2;
        pRect(-3, headTop - 3 - flicker + bob, 2, 3, '#EF4444');
        pRect(-1, headTop - 4 + flicker + bob, 3, 4, acc);
        pRect(2, headTop - 3 - flicker + bob, 2, 3, '#FB923C');
      } else if (fighterId === 'cryo') {
        pRect(-3, headTop - 2 + bob, 6, 2, sec);
        pRect(-2, headTop - 5 + bob, 4, 3, pri);
        pRect(-1, headTop - 7 + bob, 2, 2, acc);
      } else if (fighterId === 'bramble') {
        pRect(-4, headTop - 2 + bob, 3, 2, '#65A30D');
        pRect(1, headTop - 3 + bob, 3, 3, '#A3E635');
      } else if (fighterId === 'echo') {
        pRect(-4, headTop - 2 + bob, 2, 4, acc);
        pRect(headX + headW - 1, headTop - 3 + bob, 2, 3, acc);
      }

      // Visor
      pRect(0, headTop + 2 + bob, headX + headW, 3, '#09090B');
      pRect(2, headTop + 3 + bob, isTitan ? 3 : 2, 1, acc);

      // Weapon Pose
      if (def.weaponKind === 'sword') {
        pRect(3, -10 + bob, 2, 2, pri);
        for (let s = 0; s < 6; s++) {
          pRect(4 + s, -11 - s + bob, 2, 2, outline);
          pRect(4 + s, -11 - s + bob, 1, 1, acc);
        }
      } else if (def.weaponKind === 'daggers') {
        pRect(3, -9 + bob, 4, 2, acc);
        pRect(-5, -9 + bob, 3, 2, acc);
      } else if (def.weaponKind === 'hammer') {
        pRect(3, -12 + bob, 2, 6, '#78716C');
        pRect(2, -15 + bob, 5, 4, outline);
        pRect(3, -14 + bob, 3, 2, pri);
      } else if (def.weaponKind === 'staff') {
        pRect(4, -14 + bob, 1, 12, '#78716C');
        pRect(3, -17 + bob, 3, 3, acc);
      } else if (def.weaponKind === 'whip') {
        pRect(4, -9 + bob, 4, 2, pri);
        pRect(6, -7 + bob, 3, 2, acc);
      } else if (def.weaponKind === 'bow') {
        pRect(4, -14 + bob, 2, 9, pri);
        pRect(3, -12 + bob, 1, 5, acc);
      } else if (def.weaponKind === 'orbs') {
        const orbStep = Math.round(Math.sin(t * 4) * 1.2);
        pRect(5 + orbStep, -12 + bob, 3, 3, pri);
        pRect(6 + orbStep, -11 + bob, 1, 1, acc);
      } else {
        pRect(3, -10 + bob, 3, 3, outline);
        pRect(4, -9 + bob, 2, 2, acc);
      }

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [fighterId, paletteId]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      style={{ imageRendering: 'pixelated' }}
      className="block rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-900 shrink-0"
      aria-hidden="true"
    />
  );
};
