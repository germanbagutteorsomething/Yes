import React from 'react';
import { Crown, ShieldCheck } from 'lucide-react';
import type { AdminRoleColor, StaffBadgeRecord } from '../types/admin';

export type StaffBadgeSize = 'xs' | 'sm' | 'md';
export type StaffSurfaceMode = 'auto' | 'dark';

interface StaffColorTokens {
  badgeAuto: string;
  badgeDark: string;
  tileAuto: string;
  tileDark: string;
  rowAuto: string;
  rowDark: string;
  avatarAuto: string;
  avatarDark: string;
  iconAuto: string;
  iconDark: string;
}

const OWNER_TOKENS: StaffColorTokens = {
  badgeAuto:
    'bg-gradient-to-r from-amber-100 via-yellow-50 to-amber-100 dark:from-amber-950/90 dark:via-amber-900/70 dark:to-yellow-950/80 border-amber-400/85 dark:border-amber-500/65 text-amber-950 dark:text-amber-200 shadow-xs shadow-amber-500/15',
  badgeDark:
    'bg-gradient-to-r from-amber-500/25 via-yellow-500/15 to-amber-500/20 border-amber-400/65 text-amber-200 shadow-xs shadow-amber-500/15',
  tileAuto:
    'border-amber-400/80 dark:border-amber-500/55 bg-gradient-to-br from-amber-50/90 via-white to-yellow-50/60 dark:from-amber-950/40 dark:via-slate-900/95 dark:to-amber-900/20 ring-1 ring-amber-400/35 dark:ring-amber-500/30',
  tileDark:
    'border-amber-400/60 bg-gradient-to-br from-amber-500/15 via-slate-900/95 to-yellow-500/10 ring-1 ring-amber-400/30',
  rowAuto:
    'bg-gradient-to-r from-amber-50/80 via-yellow-50/35 to-transparent dark:from-amber-950/30 dark:via-amber-900/15 dark:to-transparent hover:from-amber-100/75 dark:hover:from-amber-950/45',
  rowDark:
    'bg-gradient-to-r from-amber-500/15 via-amber-500/5 to-transparent hover:from-amber-500/20',
  avatarAuto:
    'bg-gradient-to-br from-amber-400 via-amber-500 to-yellow-600 text-slate-950 border-amber-300 dark:border-amber-400/80 shadow-xs shadow-amber-500/25',
  avatarDark:
    'bg-gradient-to-br from-amber-400 via-amber-500 to-yellow-600 text-slate-950 border-amber-300/80 shadow-xs shadow-amber-500/25',
  iconAuto: 'text-amber-700 dark:text-amber-300',
  iconDark: 'text-amber-300',
};

const MOD_COLOR_TOKENS: Record<AdminRoleColor, StaffColorTokens> = {
  emerald: {
    badgeAuto:
      'bg-emerald-100/90 dark:bg-emerald-950/80 border-emerald-400/75 dark:border-emerald-500/55 text-emerald-900 dark:text-emerald-200',
    badgeDark:
      'bg-emerald-500/20 border-emerald-400/55 text-emerald-200',
    tileAuto:
      'border-emerald-400/75 dark:border-emerald-500/50 bg-gradient-to-br from-emerald-50/85 via-white to-teal-50/50 dark:from-emerald-950/35 dark:via-slate-900/95 dark:to-emerald-900/15 ring-1 ring-emerald-400/30 dark:ring-emerald-500/25',
    tileDark:
      'border-emerald-400/55 bg-gradient-to-br from-emerald-500/15 via-slate-900/95 to-teal-500/10 ring-1 ring-emerald-400/25',
    rowAuto:
      'bg-gradient-to-r from-emerald-50/75 via-emerald-50/30 to-transparent dark:from-emerald-950/25 dark:via-emerald-900/10 dark:to-transparent hover:from-emerald-100/70 dark:hover:from-emerald-950/40',
    rowDark:
      'bg-gradient-to-r from-emerald-500/12 via-emerald-500/5 to-transparent hover:from-emerald-500/20',
    avatarAuto:
      'bg-gradient-to-br from-emerald-500 to-teal-600 text-white border-emerald-300 dark:border-emerald-400/70 shadow-xs shadow-emerald-500/20',
    avatarDark:
      'bg-gradient-to-br from-emerald-500 to-teal-600 text-white border-emerald-400/70 shadow-xs shadow-emerald-500/20',
    iconAuto: 'text-emerald-700 dark:text-emerald-300',
    iconDark: 'text-emerald-300',
  },
  sky: {
    badgeAuto:
      'bg-sky-100/90 dark:bg-sky-950/80 border-sky-400/75 dark:border-sky-500/55 text-sky-900 dark:text-sky-200',
    badgeDark:
      'bg-sky-500/20 border-sky-400/55 text-sky-200',
    tileAuto:
      'border-sky-400/75 dark:border-sky-500/50 bg-gradient-to-br from-sky-50/85 via-white to-cyan-50/50 dark:from-sky-950/35 dark:via-slate-900/95 dark:to-sky-900/15 ring-1 ring-sky-400/30 dark:ring-sky-500/25',
    tileDark:
      'border-sky-400/55 bg-gradient-to-br from-sky-500/15 via-slate-900/95 to-cyan-500/10 ring-1 ring-sky-400/25',
    rowAuto:
      'bg-gradient-to-r from-sky-50/75 via-sky-50/30 to-transparent dark:from-sky-950/25 dark:via-sky-900/10 dark:to-transparent hover:from-sky-100/70 dark:hover:from-sky-950/40',
    rowDark:
      'bg-gradient-to-r from-sky-500/12 via-sky-500/5 to-transparent hover:from-sky-500/20',
    avatarAuto:
      'bg-gradient-to-br from-sky-500 to-cyan-600 text-white border-sky-300 dark:border-sky-400/70 shadow-xs shadow-sky-500/20',
    avatarDark:
      'bg-gradient-to-br from-sky-500 to-cyan-600 text-white border-sky-400/70 shadow-xs shadow-sky-500/20',
    iconAuto: 'text-sky-700 dark:text-sky-300',
    iconDark: 'text-sky-300',
  },
  amber: {
    badgeAuto:
      'bg-amber-100/90 dark:bg-amber-950/80 border-amber-400/75 dark:border-amber-500/55 text-amber-900 dark:text-amber-200',
    badgeDark:
      'bg-amber-500/20 border-amber-400/55 text-amber-200',
    tileAuto:
      'border-amber-400/75 dark:border-amber-500/50 bg-gradient-to-br from-amber-50/85 via-white to-orange-50/45 dark:from-amber-950/35 dark:via-slate-900/95 dark:to-amber-900/15 ring-1 ring-amber-400/30 dark:ring-amber-500/25',
    tileDark:
      'border-amber-400/55 bg-gradient-to-br from-amber-500/15 via-slate-900/95 to-orange-500/10 ring-1 ring-amber-400/25',
    rowAuto:
      'bg-gradient-to-r from-amber-50/75 via-amber-50/30 to-transparent dark:from-amber-950/25 dark:via-amber-900/10 dark:to-transparent hover:from-amber-100/70 dark:hover:from-amber-950/40',
    rowDark:
      'bg-gradient-to-r from-amber-500/12 via-amber-500/5 to-transparent hover:from-amber-500/20',
    avatarAuto:
      'bg-gradient-to-br from-amber-500 to-orange-600 text-white border-amber-300 dark:border-amber-400/70 shadow-xs shadow-amber-500/20',
    avatarDark:
      'bg-gradient-to-br from-amber-500 to-orange-600 text-white border-amber-400/70 shadow-xs shadow-amber-500/20',
    iconAuto: 'text-amber-700 dark:text-amber-300',
    iconDark: 'text-amber-300',
  },
  violet: {
    badgeAuto:
      'bg-violet-100/90 dark:bg-violet-950/80 border-violet-400/75 dark:border-violet-500/55 text-violet-900 dark:text-violet-200',
    badgeDark:
      'bg-violet-500/20 border-violet-400/55 text-violet-200',
    tileAuto:
      'border-violet-400/75 dark:border-violet-500/50 bg-gradient-to-br from-violet-50/85 via-white to-indigo-50/50 dark:from-violet-950/35 dark:via-slate-900/95 dark:to-violet-900/15 ring-1 ring-violet-400/30 dark:ring-violet-500/25',
    tileDark:
      'border-violet-400/55 bg-gradient-to-br from-violet-500/15 via-slate-900/95 to-indigo-500/10 ring-1 ring-violet-400/25',
    rowAuto:
      'bg-gradient-to-r from-violet-50/75 via-violet-50/30 to-transparent dark:from-violet-950/25 dark:via-violet-900/10 dark:to-transparent hover:from-violet-100/70 dark:hover:from-violet-950/40',
    rowDark:
      'bg-gradient-to-r from-violet-500/12 via-violet-500/5 to-transparent hover:from-violet-500/20',
    avatarAuto:
      'bg-gradient-to-br from-violet-500 to-indigo-600 text-white border-violet-300 dark:border-violet-400/70 shadow-xs shadow-violet-500/20',
    avatarDark:
      'bg-gradient-to-br from-violet-500 to-indigo-600 text-white border-violet-400/70 shadow-xs shadow-violet-500/20',
    iconAuto: 'text-violet-700 dark:text-violet-300',
    iconDark: 'text-violet-300',
  },
  rose: {
    badgeAuto:
      'bg-rose-100/90 dark:bg-rose-950/80 border-rose-400/75 dark:border-rose-500/55 text-rose-900 dark:text-rose-200',
    badgeDark:
      'bg-rose-500/20 border-rose-400/55 text-rose-200',
    tileAuto:
      'border-rose-400/75 dark:border-rose-500/50 bg-gradient-to-br from-rose-50/85 via-white to-pink-50/50 dark:from-rose-950/35 dark:via-slate-900/95 dark:to-rose-900/15 ring-1 ring-rose-400/30 dark:ring-rose-500/25',
    tileDark:
      'border-rose-400/55 bg-gradient-to-br from-rose-500/15 via-slate-900/95 to-pink-500/10 ring-1 ring-rose-400/25',
    rowAuto:
      'bg-gradient-to-r from-rose-50/75 via-rose-50/30 to-transparent dark:from-rose-950/25 dark:via-rose-900/10 dark:to-transparent hover:from-rose-100/70 dark:hover:from-rose-950/40',
    rowDark:
      'bg-gradient-to-r from-rose-500/12 via-rose-500/5 to-transparent hover:from-rose-500/20',
    avatarAuto:
      'bg-gradient-to-br from-rose-500 to-pink-600 text-white border-rose-300 dark:border-rose-400/70 shadow-xs shadow-rose-500/20',
    avatarDark:
      'bg-gradient-to-br from-rose-500 to-pink-600 text-white border-rose-400/70 shadow-xs shadow-rose-500/20',
    iconAuto: 'text-rose-700 dark:text-rose-300',
    iconDark: 'text-rose-300',
  },
  stone: {
    badgeAuto:
      'bg-stone-200/90 dark:bg-stone-800/90 border-stone-400/75 dark:border-stone-500/60 text-stone-900 dark:text-stone-100',
    badgeDark:
      'bg-stone-500/25 border-stone-400/55 text-stone-200',
    tileAuto:
      'border-stone-400/75 dark:border-stone-500/55 bg-gradient-to-br from-stone-100/85 via-white to-slate-50/60 dark:from-stone-900/55 dark:via-slate-900/95 dark:to-stone-900/25 ring-1 ring-stone-400/30 dark:ring-stone-500/25',
    tileDark:
      'border-stone-400/55 bg-gradient-to-br from-stone-500/15 via-slate-900/95 to-slate-800/40 ring-1 ring-stone-400/25',
    rowAuto:
      'bg-gradient-to-r from-stone-100/80 via-stone-50/35 to-transparent dark:from-stone-900/40 dark:via-stone-900/15 dark:to-transparent hover:from-stone-200/70 dark:hover:from-stone-800/50',
    rowDark:
      'bg-gradient-to-r from-stone-500/15 via-stone-500/5 to-transparent hover:from-stone-500/20',
    avatarAuto:
      'bg-gradient-to-br from-stone-600 to-slate-700 text-white border-stone-300 dark:border-stone-500/70 shadow-xs shadow-stone-500/20',
    avatarDark:
      'bg-gradient-to-br from-stone-500 to-slate-700 text-white border-stone-400/70 shadow-xs shadow-stone-500/20',
    iconAuto: 'text-stone-700 dark:text-stone-300',
    iconDark: 'text-stone-300',
  },
};

function resolveTokens(badge?: StaffBadgeRecord | null): StaffColorTokens | null {
  if (!badge) return null;
  if (badge.role === 'owner') return OWNER_TOKENS;
  return MOD_COLOR_TOKENS[badge.color] || MOD_COLOR_TOKENS.violet;
}

export function getStaffTileClasses(
  badge?: StaffBadgeRecord | null,
  surface: StaffSurfaceMode = 'auto'
): string {
  const tokens = resolveTokens(badge);
  if (!tokens) return '';
  return surface === 'dark' ? tokens.tileDark : tokens.tileAuto;
}

export function getStaffRowClasses(
  badge?: StaffBadgeRecord | null,
  surface: StaffSurfaceMode = 'auto'
): string {
  const tokens = resolveTokens(badge);
  if (!tokens) return '';
  return surface === 'dark' ? tokens.rowDark : tokens.rowAuto;
}

export function getStaffAvatarClasses(
  badge?: StaffBadgeRecord | null,
  surface: StaffSurfaceMode = 'auto'
): string {
  const tokens = resolveTokens(badge);
  if (!tokens) return '';
  return surface === 'dark' ? tokens.avatarDark : tokens.avatarAuto;
}

export function getStaffIconColorClasses(
  badge?: StaffBadgeRecord | null,
  surface: StaffSurfaceMode = 'auto'
): string {
  const tokens = resolveTokens(badge);
  if (!tokens) return '';
  return surface === 'dark' ? tokens.iconDark : tokens.iconAuto;
}

interface StaffBadgeProps {
  badge?: StaffBadgeRecord | null;
  size?: StaffBadgeSize;
  surface?: StaffSurfaceMode;
  showRoleOnMobile?: boolean;
  className?: string;
}

export const StaffBadge: React.FC<StaffBadgeProps> = ({
  badge,
  size = 'sm',
  surface = 'auto',
  showRoleOnMobile = true,
  className = '',
}) => {
  const tokens = resolveTokens(badge);
  if (!badge || !tokens) return null;

  const isOwner = badge.role === 'owner';
  const roleLabel = badge.roleName?.trim() || (isOwner ? 'Owner' : 'Staff');
  const Icon = isOwner ? Crown : ShieldCheck;

  const sizeClasses =
    size === 'xs'
      ? 'px-1.5 py-0.5 text-[10px] leading-none gap-1'
      : size === 'md'
      ? 'px-2.5 py-1 text-xs leading-none gap-1.5'
      : 'px-2 py-0.5 text-[11px] leading-none gap-1';

  const iconSizeClass = size === 'xs' ? 'w-2.5 h-2.5' : size === 'md' ? 'w-3.5 h-3.5' : 'w-3 h-3';
  const colorClasses = surface === 'dark' ? tokens.badgeDark : tokens.badgeAuto;
  const iconTone = surface === 'dark' ? tokens.iconDark : tokens.iconAuto;

  return (
    <span
      title={`Verified SquareEight ${roleLabel}`}
      className={`inline-flex items-center rounded-md border font-bold tracking-tight whitespace-nowrap shrink-0 select-none ${sizeClasses} ${colorClasses} ${className}`}
    >
      <Icon className={`${iconSizeClass} shrink-0 ${iconTone}`} strokeWidth={2.4} />
      <span className={showRoleOnMobile ? 'inline' : 'hidden sm:inline'}>{roleLabel}</span>
    </span>
  );
};
