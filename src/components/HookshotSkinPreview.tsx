import React, { useEffect, useRef } from 'react';
import type { HookshotOutfitDef, HookshotWebSkinDef } from '../types/hookshot';
import {
  drawCourierOutfitBody,
  drawHookWebStrand,
  getOutfitTexturePattern,
} from '../utils/hookshotTextures';

interface HookshotOutfitPreviewProps {
  outfit: HookshotOutfitDef;
  size?: number;
  className?: string;
}

export const HookshotOutfitPreview: React.FC<HookshotOutfitPreviewProps> = ({
  outfit,
  size = 84,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);

    ctx.save();
    ctx.scale(dpr, dpr);

    // Subtle textured swatch backdrop showing the fabric close-up!
    const bg = ctx.createLinearGradient(0, 0, 0, size);
    bg.addColorStop(0, '#292524');
    bg.addColorStop(1, '#1C1917');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    const pat = getOutfitTexturePattern(ctx, outfit);
    if (pat) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, size, size);
      ctx.restore();
    }

    // Soft spotlight behind character
    const spot = ctx.createRadialGradient(
      size * 0.52,
      size * 0.54,
      4,
      size * 0.52,
      size * 0.54,
      size * 0.48
    );
    spot.addColorStop(0, 'rgba(255,255,255,0.16)');
    spot.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, size, size);

    // Flowing scarf ribbon behind torso
    const cx = size * 0.5;
    const footY = size * 0.87;
    const scale = size / 66;
    ctx.save();
    ctx.translate(cx, footY);
    ctx.scale(scale, scale);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1C1917';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(-4, -28);
    ctx.quadraticCurveTo(-18, -26, -24, -17);
    ctx.stroke();
    ctx.strokeStyle = outfit.scarf;
    ctx.lineWidth = 6.5;
    ctx.stroke();
    ctx.strokeStyle = outfit.scarfTip;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-17, -23);
    ctx.lineTo(-24, -17);
    ctx.stroke();

    drawCourierOutfitBody(ctx, outfit, {
      stride: 3.5,
      grounded: false,
      hooked: true,
      clockTime: 0.4,
    });

    ctx.restore();
    ctx.restore();
  }, [outfit, size]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      className={`block shrink-0 rounded-xl border border-stone-700/80 ${className}`}
      aria-hidden="true"
    />
  );
};

interface HookshotWebPreviewProps {
  webSkin: HookshotWebSkinDef;
  width?: number;
  height?: number;
  animate?: boolean;
  className?: string;
}

export const HookshotWebPreview: React.FC<HookshotWebPreviewProps> = ({
  webSkin,
  width = 160,
  height = 68,
  animate = false,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    let rafId: number | null = null;
    const drawFrame = (clockTime: number) => {
      ctx.save();
      ctx.scale(dpr, dpr);

      const bg = ctx.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, '#1C1917');
      bg.addColorStop(1, '#292524');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      const x1 = 18;
      const y1 = height - 16;
      const x2 = width - 22;
      const y2 = 18;

      drawHookWebStrand(ctx, webSkin, x1, y1, x2, y2, clockTime, 0);

      // Anchor brass ring on top right
      ctx.fillStyle = '#292524';
      ctx.beginPath();
      ctx.arc(x2, y2, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FCD34D';
      ctx.beginPath();
      ctx.arc(x2, y2, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#451A03';
      ctx.beginPath();
      ctx.arc(x2, y2, 3.8, 0, Math.PI * 2);
      ctx.fill();

      // Small launch node on bottom left
      ctx.fillStyle = webSkin.primary;
      ctx.strokeStyle = '#1C1917';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x1, y1, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    };

    if (animate) {
      const start = performance.now();
      const tick = (now: number) => {
        drawFrame((now - start) / 1000);
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    } else {
      drawFrame(0.35);
    }

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [webSkin, width, height, animate]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width, height }}
      className={`block shrink-0 rounded-xl border border-stone-700/80 ${className}`}
      aria-hidden="true"
    />
  );
};
