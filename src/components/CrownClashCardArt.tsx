import React from 'react';
import type { CrownClashCardId } from '../types/crownclash';

interface CrownClashCardArtProps {
  cardId: CrownClashCardId;
  className?: string;
}

/** Crisp inline SVG character/spell portraits matching Crown Clash Canvas2D silhouettes. */
export const CrownClashCardArt: React.FC<CrownClashCardArtProps> = ({
  cardId,
  className = 'w-full h-full',
}) => {
  switch (cardId) {
    case 'knight':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path d="M18 48 L22 22 L42 22 L46 48 Z" fill="#1d4ed8" />
          <circle cx="32" cy="24" r="13" fill="#cbd5e1" stroke="#334155" strokeWidth="2.5" />
          <rect x="29" y="6" width="6" height="10" rx="2" fill="#f59e0b" />
          <rect x="24" y="21" width="16" height="5" rx="2" fill="#1e293b" />
          <path d="M46 14 L54 20 L42 40 L37 36 Z" fill="#f8fafc" stroke="#475569" strokeWidth="1.5" />
          <path d="M12 28 L25 28 L23 44 Q18 50 12 44 Z" fill="#2563eb" stroke="#f59e0b" strokeWidth="2" />
        </svg>
      );
    case 'archers':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <circle cx="23" cy="24" r="9" fill="#ec4899" stroke="#500724" strokeWidth="2" />
          <circle cx="41" cy="22" r="9" fill="#f472b6" stroke="#500724" strokeWidth="2" />
          <path d="M13 48 Q23 30 33 48 Z" fill="#10b981" />
          <path d="M31 48 Q41 28 51 48 Z" fill="#059669" />
          <path d="M44 10 Q56 26 44 42" fill="none" stroke="#fde68a" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="36" y1="26" x2="54" y2="26" stroke="#fef3c7" strokeWidth="2.5" />
        </svg>
      );
    case 'giant':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <rect x="13" y="26" width="38" height="28" rx="12" fill="#92400e" stroke="#451a03" strokeWidth="2.5" />
          <circle cx="32" cy="22" r="13" fill="#f5cba7" stroke="#78350f" strokeWidth="2.2" />
          <path d="M22 25 Q32 34 42 25" fill="#d97706" />
          <circle cx="13" cy="40" r="8" fill="#e6b89c" stroke="#78350f" strokeWidth="2" />
          <circle cx="51" cy="40" r="8" fill="#e6b89c" stroke="#78350f" strokeWidth="2" />
          <rect x="26" y="42" width="12" height="6" rx="1.5" fill="#f59e0b" />
        </svg>
      );
    case 'goblins':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path d="M12 24 L20 28 L16 34 Z" fill="#22c55e" />
          <path d="M52 24 L44 28 L48 34 Z" fill="#22c55e" />
          <circle cx="32" cy="30" r="14" fill="#22c55e" stroke="#14532d" strokeWidth="2.5" />
          <circle cx="26" cy="28" r="3.5" fill="#fef08a" />
          <circle cx="38" cy="28" r="3.5" fill="#fef08a" />
          <circle cx="27" cy="28" r="1.4" fill="#052e16" />
          <circle cx="39" cy="28" r="1.4" fill="#052e16" />
          <path d="M23 37 Q32 42 41 37" fill="none" stroke="#14532d" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M46 16 L54 22 L45 40 Z" fill="#e2e8f0" />
        </svg>
      );
    case 'musketeer':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <ellipse cx="32" cy="20" rx="20" ry="7" fill="#4c1d95" stroke="#1e1b4b" strokeWidth="2" />
          <path d="M21 20 Q24 8 43 16 L40 22 Z" fill="#6d28d9" />
          <circle cx="32" cy="28" r="10" fill="#fde68a" stroke="#78350f" strokeWidth="1.8" />
          <path d="M18 52 Q32 34 46 52 Z" fill="#7c3aed" />
          <rect x="28" y="34" width="28" height="6" rx="2" fill="#cbd5e1" stroke="#1e293b" strokeWidth="1.5" />
          <circle cx="48" cy="14" r="4" fill="#f59e0b" />
        </svg>
      );
    case 'babydragon':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path d="M22 30 L4 18 L10 40 Z" fill="#059669" />
          <path d="M42 30 L60 18 L54 40 Z" fill="#059669" />
          <circle cx="32" cy="30" r="14" fill="#10b981" stroke="#064e3b" strokeWidth="2.5" />
          <circle cx="27" cy="26" r="3" fill="#fef08a" />
          <circle cx="37" cy="26" r="3" fill="#fef08a" />
          <circle cx="32" cy="40" r="6" fill="#fb923c" />
          <circle cx="32" cy="40" r="3" fill="#fef08a" />
        </svg>
      );
    case 'hogrider':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <ellipse cx="32" cy="42" rx="18" ry="12" fill="#78350f" stroke="#451a03" strokeWidth="2" />
          <path d="M16 42 L11 36 M48 42 L53 36" stroke="#fef3c7" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="32" cy="24" r="10" fill="#a16207" stroke="#422006" strokeWidth="2" />
          <rect x="29" y="10" width="6" height="8" rx="2" fill="#1c1917" />
          <rect x="44" y="12" width="12" height="9" rx="2" fill="#cbd5e1" stroke="#334155" strokeWidth="1.5" />
          <line x1="48" y1="21" x2="39" y2="38" stroke="#92400e" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );
    case 'valkyrie':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <circle cx="32" cy="32" r="22" fill="none" stroke="#fb923c" strokeWidth="4" strokeDasharray="16 8" />
          <path d="M18 50 Q32 30 46 50 Z" fill="#ea580c" />
          <circle cx="32" cy="24" r="11" fill="#fde68a" stroke="#7c2d12" strokeWidth="2" />
          <path d="M19 22 Q32 8 45 22 L42 28 Q32 18 22 28 Z" fill="#f97316" />
          <path d="M44 16 Q56 26 44 36 Z" fill="#fef3c7" stroke="#78350f" strokeWidth="1.5" />
        </svg>
      );
    case 'skarmy':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          {[
            { x: 20, y: 24, r: 9 },
            { x: 44, y: 26, r: 9 },
            { x: 32, y: 38, r: 11 },
          ].map((s, i) => (
            <g key={i}>
              <circle cx={s.x} cy={s.y} r={s.r} fill="#f5f5f4" stroke="#44403c" strokeWidth="2" />
              <circle cx={s.x - s.r * 0.32} cy={s.y - 1} r={s.r * 0.22} fill="#1c1917" />
              <circle cx={s.x + s.r * 0.32} cy={s.y - 1} r={s.r * 0.22} fill="#1c1917" />
            </g>
          ))}
        </svg>
      );
    case 'cannon':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <circle cx="24" cy="44" r="9" fill="#92400e" stroke="#451a03" strokeWidth="2.5" />
          <circle cx="40" cy="44" r="9" fill="#92400e" stroke="#451a03" strokeWidth="2.5" />
          <rect x="14" y="20" width="38" height="16" rx="6" transform="rotate(-14 33 28)" fill="#334155" stroke="#0f172a" strokeWidth="2.5" />
          <circle cx="51" cy="23" r="4" fill="#f97316" />
        </svg>
      );
    case 'fireball':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path d="M12 10 L40 24 L26 42 Z" fill="#dc2626" opacity="0.85" />
          <circle cx="38" cy="36" r="16" fill="#f97316" stroke="#7c2d12" strokeWidth="2" />
          <circle cx="40" cy="38" r="10" fill="#facc15" />
          <circle cx="42" cy="40" r="5" fill="#fef9c3" />
        </svg>
      );
    case 'zap':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <circle cx="32" cy="32" r="22" fill="#0284c7" opacity="0.45" />
          <path
            d="M36 6 L16 34 L30 34 L26 58 L48 28 L34 28 Z"
            fill="#fef08a"
            stroke="#0284c7"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'pekka':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path d="M18 10 L26 24 L14 26 Z" fill="#312e81" stroke="#6366f1" strokeWidth="1.5" />
          <path d="M46 10 L38 24 L50 26 Z" fill="#312e81" stroke="#6366f1" strokeWidth="1.5" />
          <rect x="16" y="20" width="32" height="30" rx="8" fill="#1e1b4b" stroke="#4f46e5" strokeWidth="2.5" />
          <path d="M22 30 L42 30 L38 36 L26 36 Z" fill="#22d3ee" />
          <path d="M48 12 L56 18 L48 48 L43 44 Z" fill="#cbd5e1" stroke="#334155" strokeWidth="1.5" />
          <rect x="20" y="42" width="24" height="6" rx="2" fill="#ec4899" opacity="0.85" />
        </svg>
      );
    case 'wizard':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path d="M16 52 Q32 24 48 52 Z" fill="#1d4ed8" stroke="#1e3a8a" strokeWidth="2" />
          <path d="M18 28 Q32 6 46 28 Z" fill="#1e40af" stroke="#f59e0b" strokeWidth="1.5" />
          <circle cx="32" cy="29" r="9" fill="#fde68a" stroke="#78350f" strokeWidth="1.8" />
          <path d="M24 33 Q32 42 40 33" fill="#451a03" />
          <circle cx="48" cy="20" r="10" fill="#f97316" />
          <circle cx="48" cy="20" r="5" fill="#fef08a" />
          <circle cx="15" cy="28" r="6" fill="#fb923c" />
        </svg>
      );
    case 'minions':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path d="M8 22 L22 28 L12 40 Z" fill="#1e3a8a" />
          <path d="M56 22 L42 28 L52 40 Z" fill="#1e3a8a" />
          <circle cx="32" cy="28" r="12" fill="#2563eb" stroke="#0f172a" strokeWidth="2" />
          <circle cx="22" cy="40" r="8" fill="#3b82f6" stroke="#0f172a" strokeWidth="1.8" />
          <circle cx="42" cy="40" r="8" fill="#3b82f6" stroke="#0f172a" strokeWidth="1.8" />
          <circle cx="28" cy="26" r="2.8" fill="#f8fafc" />
          <circle cx="36" cy="26" r="2.8" fill="#f8fafc" />
          <path d="M24 14 L28 20 L21 20 Z" fill="#0f172a" />
          <path d="M40 14 L36 20 L43 20 Z" fill="#0f172a" />
        </svg>
      );
    case 'prince':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <ellipse cx="30" cy="44" rx="18" ry="11" fill="#f8fafc" stroke="#92400e" strokeWidth="2" />
          <path d="M20 44 L40 44 L36 52 L24 52 Z" fill="#2563eb" />
          <rect x="22" y="20" width="16" height="20" rx="5" fill="#facc15" stroke="#854d0e" strokeWidth="2" />
          <circle cx="30" cy="17" r="8" fill="#fde047" stroke="#854d0e" strokeWidth="2" />
          <path d="M40 34 L58 8 L46 38 Z" fill="#eab308" stroke="#fef9c3" strokeWidth="1.2" />
        </svg>
      );
    case 'witch':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path d="M14 54 Q32 22 50 54 Z" fill="#4c1d95" stroke="#2e1065" strokeWidth="2" />
          <path d="M18 26 Q32 4 46 26 Z" fill="#6b21a8" />
          <circle cx="32" cy="28" r="9" fill="#f3e8ff" />
          <circle cx="29" cy="27" r="2.2" fill="#e879f9" />
          <circle cx="35" cy="27" r="2.2" fill="#e879f9" />
          <line x1="50" y1="16" x2="46" y2="54" stroke="#78350f" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="50" cy="14" r="6" fill="#e879f9" stroke="#f5d0fe" strokeWidth="1.5" />
          <circle cx="15" cy="40" r="6" fill="#f5f5f4" stroke="#44403c" strokeWidth="1.5" />
        </svg>
      );
    case 'golem':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path d="M12 46 L18 18 L46 18 L52 46 L42 54 L22 54 Z" fill="#475569" stroke="#1e293b" strokeWidth="2.5" />
          <path d="M22 24 L29 18 L34 28 L24 34 Z" fill="#64748b" />
          <path d="M36 22 L44 26 L42 36 L34 32 Z" fill="#d946ef" opacity="0.85" />
          <circle cx="25" cy="30" r="3" fill="#f0abfc" />
          <circle cx="39" cy="30" r="3" fill="#f0abfc" />
          <path d="M20 42 L32 48 L44 42" fill="none" stroke="#e879f9" strokeWidth="2.5" />
        </svg>
      );
    case 'tesla':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <rect x="20" y="34" width="24" height="20" rx="4" fill="#78350f" stroke="#451a03" strokeWidth="2" />
          <rect x="28" y="18" width="8" height="20" rx="2" fill="#334155" stroke="#0f172a" strokeWidth="1.8" />
          <circle cx="32" cy="18" r="9" fill="#06b6d4" stroke="#cffafe" strokeWidth="2" />
          <path d="M14 14 L24 18 M50 14 L40 18 M32 2 L32 9" stroke="#fef08a" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'freeze':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <circle cx="32" cy="32" r="24" fill="#0284c7" opacity="0.38" />
          <g stroke="#e0f2fe" strokeWidth="3.5" strokeLinecap="round">
            <line x1="32" y1="8" x2="32" y2="56" />
            <line x1="11" y1="20" x2="53" y2="44" />
            <line x1="53" y1="20" x2="11" y2="44" />
          </g>
          <polygon points="32,18 42,32 32,46 22,32" fill="#67e8f9" stroke="#f0f9ff" strokeWidth="2" />
        </svg>
      );
  }
};
