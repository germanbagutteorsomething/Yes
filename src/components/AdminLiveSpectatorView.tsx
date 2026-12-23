import React, { useMemo } from 'react';
import {
  Activity,
  Car,
  Heart,
  Sparkles,
  Star,
  Swords,
  Timer,
  X,
} from 'lucide-react';
import { getDriftTrackById, sampleClosedTrackSpline } from '../data/driftTracks';
import { BRAWL_FIGHTERS_BY_ID, BRAWL_STAGES_BY_ID } from '../data/brawlData';
import type { AdminControlledGameId, LiveArcadeSessionRecord } from '../types/admin';
import type { DriftTrackId } from '../types/drift';
import type { BrawlFighterId, BrawlStageId } from '../types/brawl';

interface AdminLiveSpectatorViewProps {
  session: LiveArcadeSessionRecord;
  nowMs: number;
  onClose: () => void;
}

const GAME_TITLES: Record<AdminControlledGameId, string> = {
  chess: 'SquareEight Chess',
  pool: 'Pool 2.0 Billiards',
  brawl: 'Skybound Brawl',
  striker: 'Striker Shootout 3D',
  drift: 'Apex GT Racing 3D',
  ski: 'Cork7 Alpine Ski',
  heist: 'Metro Heist 3D',
  referee: 'Pitch Official: Referee Sim',
  sketch: 'SketchRush Solo',
  hookshot: 'Hookshot Courier',
  autobahn: 'Autobahn Sim',
  batcave: 'Bat Cave',
  blockblast: 'Block Blast',
  brickblitz: 'Brick Blitz',
  dinorunner: 'Dino Runner',
  casino: 'Grand Salon Casino',
  pixelpfad: "Pixelpfad (Jump'n'Run)",
  metrodash: 'Metro Dash 3D',
  crownclash: 'Crown Clash 3D',
};

const POOL_BALL_COLORS: Record<number, string> = {
  0: '#F8FAFC',
  1: '#EAB308',
  2: '#2563EB',
  3: '#DC2626',
  4: '#7C3AED',
  5: '#EA580C',
  6: '#16A34A',
  7: '#881337',
  8: '#111827',
  9: '#EAB308',
  10: '#2563EB',
  11: '#DC2626',
  12: '#7C3AED',
  13: '#EA580C',
  14: '#16A34A',
  15: '#881337',
};

function parseStateJson(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function formatAgeSec(tsMs: number, nowMs: number): string {
  if (!tsMs) return 'Just now';
  const diff = Math.max(0, Math.floor((nowMs - tsMs) / 1000));
  if (diff < 5) return 'Live now';
  if (diff < 60) return `${diff}s ago`;
  return `${Math.floor(diff / 60)}m ago`;
}

export const AdminLiveSpectatorView: React.FC<AdminLiveSpectatorViewProps> = ({
  session,
  nowMs,
  onClose,
}) => {
  const data = useMemo(() => parseStateJson(session.stateJson), [session.stateJson]);
  const isLive = session.status === 'live';

  const renderPoolView = () => {
    const balls = Array.isArray(data.balls)
      ? (data.balls as { id: number; x: number; y: number; p?: number }[])
      : [];
    const potted = Array.isArray(data.potted) ? (data.potted as number[]) : [];
    const turn = Number(data.turn ?? 1);
    const mode = String(data.mode ?? 'vs-ai');
    const banner = String(data.banner ?? '');
    const g1 = String(data.g1 ?? '');
    const g2 = String(data.g2 ?? '');

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-mono">
            <span className="rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
              {turn === 1 ? session.nickname : mode === 'vs-ai' ? 'AI Bot' : 'Player 2'} to Shoot
            </span>
            {(g1 || g2) && (
              <span className="text-stone-500 dark:text-stone-400">
                P1: {g1 || 'Open'} · {mode === 'vs-ai' ? 'Bot' : 'P2'}: {g2 || 'Open'}
              </span>
            )}
          </div>
          <span className="font-mono text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
            {potted.length} Potted
          </span>
        </div>

        <svg
          viewBox="0 0 880 440"
          className="w-full rounded-xl border border-stone-300 dark:border-stone-700 shadow-inner bg-[#4b2e1b]"
          aria-label="Live Pool Table"
        >
          {/* Walnut Cushion Rails & Felt */}
          <rect x="0" y="0" width="880" height="440" rx="18" fill="#52321c" />
          <rect x="42" y="42" width="796" height="356" rx="8" fill="#0f5c3a" stroke="#093822" strokeWidth="4" />
          <line x1="228" y1="42" x2="228" y2="398" stroke="rgba(255,255,255,0.16)" strokeWidth="2" />
          <circle cx="626" cy="220" r="4" fill="rgba(255,255,255,0.22)" />

          {/* Pockets */}
          {[
            [46, 46],
            [440, 40],
            [834, 46],
            [46, 394],
            [440, 400],
            [834, 394],
          ].map(([cx, cy], idx) => (
            <circle key={idx} cx={cx} cy={cy} r="21" fill="#09090b" stroke="#27272a" strokeWidth="2" />
          ))}

          {/* Active Balls */}
          {balls
            .filter((b) => !b.p)
            .map((b) => {
              const color = POOL_BALL_COLORS[b.id] ?? '#cbd5e1';
              const isStripe = b.id >= 9 && b.id <= 15;
              return (
                <g key={b.id}>
                  <circle
                    cx={b.x}
                    cy={b.y}
                    r="12.2"
                    fill={isStripe ? '#f8fafc' : color}
                    stroke="#0f172a"
                    strokeWidth="1.2"
                  />
                  {isStripe && (
                    <rect
                      x={b.x - 10}
                      y={b.y - 5}
                      width="20"
                      height="10"
                      rx="3"
                      fill={color}
                    />
                  )}
                  {b.id !== 0 && (
                    <>
                      <circle cx={b.x} cy={b.y} r="5.4" fill="#ffffff" />
                      <text
                        x={b.x}
                        y={b.y + 3.2}
                        textAnchor="middle"
                        fontSize="8.5"
                        fontWeight="700"
                        fill="#111827"
                      >
                        {b.id}
                      </text>
                    </>
                  )}
                </g>
              );
            })}
        </svg>

        {banner && (
          <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs text-stone-700 dark:text-stone-300">
            {banner}
          </div>
        )}
      </div>
    );
  };

  const renderRefereeView = () => {
    const radar = data.radar as
      | {
          bx: number;
          by: number;
          rx: number;
          ry: number;
          ix?: number;
          iy?: number;
          h: [number, number][];
          a: [number, number][];
        }
      | null
      | undefined;

    const home = Number(data.home ?? 0);
    const away = Number(data.away ?? 0);
    const min = Number(data.min ?? 0);
    const half = Number(data.half ?? 1);
    const cred = Number(data.cred ?? 100);
    const acc = Number(data.acc ?? 100);
    const yellows = Number(data.y ?? 0);
    const reds = Number(data.r ?? 0);
    const pens = Number(data.p ?? 0);
    const varOpen = Boolean(data.varOpen);
    const banner = String(data.banner ?? 'Live Officiating');

    return (
      <div className="space-y-3">
        <div className="grid grid-cols-3 items-center rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-950 text-white px-4 py-3 tabular-nums">
          <div className="text-left">
            <div className="text-[10px] font-mono uppercase text-rose-400">Home</div>
            <div className="font-mono text-2xl font-bold">{home}</div>
          </div>
          <div className="text-center">
            <div className="font-mono text-xs text-emerald-400 font-bold">
              {min}&apos; · Half {half}
            </div>
            {varOpen && (
              <div className="mt-1 inline-block rounded bg-amber-500/20 border border-amber-400/50 px-2 py-0.5 font-mono text-[10px] text-amber-300">
                VAR REVIEW
              </div>
            )}
          </div>
          <div className="text-right">
            <div className="text-[10px] font-mono uppercase text-sky-400">Away</div>
            <div className="font-mono text-2xl font-bold">{away}</div>
          </div>
        </div>

        {radar && (
          <svg
            viewBox="0 0 105 68"
            className="w-full max-h-64 rounded-xl border border-emerald-900 bg-emerald-950 shadow-inner"
            aria-label="Live Pitch Radar"
          >
            <rect x="1" y="1" width="103" height="66" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="0.9" />
            <line x1="52.5" y1="1" x2="52.5" y2="67" stroke="rgba(255,255,255,0.3)" strokeWidth="0.7" />
            <circle cx="52.5" cy="34" r="9.15" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="0.7" />
            <rect x="1" y="13.8" width="16.5" height="40.4" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="0.7" />
            <rect x="87.5" y="13.8" width="16.5" height="40.4" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="0.7" />
            {Array.isArray(radar.h) &&
              radar.h.map(([x, y], i) => (
                <circle key={`h-${i}`} cx={x} cy={y} r="1.7" fill="#f43f5e" />
              ))}
            {Array.isArray(radar.a) &&
              radar.a.map(([x, y], i) => (
                <circle key={`a-${i}`} cx={x} cy={y} r="1.7" fill="#38bdf8" />
              ))}
            {radar.ix !== undefined && radar.iy !== undefined && (
              <circle cx={radar.ix} cy={radar.iy} r="4.8" fill="none" stroke="#f97316" strokeWidth="1.2" />
            )}
            <circle cx={radar.bx} cy={radar.by} r="1.9" fill="#ffffff" stroke="#09090b" strokeWidth="0.6" />
            <circle cx={radar.rx} cy={radar.ry} r="2.4" fill="#facc15" stroke="#09090b" strokeWidth="0.7" />
          </svg>
        )}

        <div className="grid grid-cols-5 gap-2 text-center font-mono text-xs tabular-nums">
          <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-2">
            <div className="text-[10px] text-stone-500">Credibility</div>
            <div className="font-bold text-emerald-600 dark:text-emerald-400">{cred}%</div>
          </div>
          <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-2">
            <div className="text-[10px] text-stone-500">Accuracy</div>
            <div className="font-bold text-sky-600 dark:text-sky-400">{acc}%</div>
          </div>
          <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-2">
            <div className="text-[10px] text-stone-500">Yellows</div>
            <div className="font-bold text-amber-500">{yellows}</div>
          </div>
          <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-2">
            <div className="text-[10px] text-stone-500">Reds</div>
            <div className="font-bold text-rose-500">{reds}</div>
          </div>
          <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-2">
            <div className="text-[10px] text-stone-500">Penalties</div>
            <div className="font-bold text-stone-800 dark:text-stone-200">{pens}</div>
          </div>
        </div>

        <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs text-stone-700 dark:text-stone-300">
          {banner}
        </div>
      </div>
    );
  };

  const renderDriftView = () => {
    const trackId = (String(data.trackId ?? 'coastal-twilight') || 'coastal-twilight') as DriftTrackId;
    const track = getDriftTrackById(trackId);
    const sampled = sampleClosedTrackSpline(track, 96);
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of sampled.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const pad = 24;
    const span = Math.max(maxX - minX, maxZ - minZ, 1) + pad * 2;
    const mapX = (x: number) => ((x - minX + pad) / span) * 100;
    const mapZ = (z: number) => ((z - minZ + pad) / span) * 100;
    const d =
      sampled.points
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${mapX(p.x).toFixed(1)} ${mapZ(p.z).toFixed(1)}`)
        .join(' ') + ' Z';

    const px = Number(data.px ?? 0);
    const pz = Number(data.pz ?? 0);
    const rivals = Array.isArray(data.rivals)
      ? (data.rivals as { n: string; x: number; z: number; c: string }[])
      : [];

    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
          <svg
            viewBox="0 0 100 100"
            className="w-full max-h-56 rounded-xl border border-stone-800 bg-stone-950 p-2"
            aria-label="Live Track Radar"
          >
            <path d={d} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="4.2" strokeLinejoin="round" />
            <path d={d} fill="none" stroke="rgba(16,185,129,0.55)" strokeWidth="1.2" strokeLinejoin="round" />
            {rivals.map((r, i) => (
              <circle
                key={i}
                cx={mapX(r.x)}
                cy={mapZ(r.z)}
                r="2.4"
                fill={r.c || '#38bdf8'}
                stroke="#09090b"
                strokeWidth="0.7"
              />
            ))}
            <circle
              cx={mapX(px)}
              cy={mapZ(pz)}
              r="3.2"
              fill="#facc15"
              stroke="#09090b"
              strokeWidth="0.8"
            />
          </svg>

          <div className="grid grid-cols-2 gap-2.5 font-mono text-xs tabular-nums">
            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
              <div className="text-[10px] text-stone-500">Track</div>
              <div className="font-bold text-stone-900 dark:text-stone-100 truncate">{track.name}</div>
            </div>
            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
              <div className="text-[10px] text-stone-500">Standing</div>
              <div className="font-bold text-emerald-600 dark:text-emerald-400">
                P{Number(data.pos ?? 1)} / {Number(data.totalCars ?? 1)}
              </div>
            </div>
            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
              <div className="text-[10px] text-stone-500">Speed</div>
              <div className="font-bold text-stone-900 dark:text-stone-100">{Number(data.speed ?? 0)} km/h</div>
            </div>
            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
              <div className="text-[10px] text-stone-500">Lap</div>
              <div className="font-bold text-stone-900 dark:text-stone-100">
                {Number(data.lap ?? 1)} / {Number(data.totalLaps ?? 3)}
              </div>
            </div>
            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
              <div className="text-[10px] text-stone-500">Nitro</div>
              <div className="font-bold text-sky-600 dark:text-sky-400">{Number(data.nitro ?? 100)}%</div>
            </div>
            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
              <div className="text-[10px] text-stone-500">Drift Pts</div>
              <div className="font-bold text-amber-500">{Number(data.driftPts ?? 0).toLocaleString()}</div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderBrawlView = () => {
    const stageId = String(data.stageId ?? 'sky-sanctuary') as BrawlStageId;
    const stageDef = BRAWL_STAGES_BY_ID[stageId];
    const timeLeft = data.timeLeft as number | null | undefined;
    const fighters = Array.isArray(data.fighters)
      ? (data.fighters as {
          id: string;
          name: string;
          fId: BrawlFighterId;
          isHuman: boolean;
          team: number;
          pct: number;
          stocks: number;
          kos: number;
          elim: boolean;
          hp?: number;
          maxHp?: number;
          ult?: number;
        }[])
      : [];

    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs font-mono">
          <span className="inline-flex items-center gap-1.5 text-stone-700 dark:text-stone-300 font-semibold">
            <Swords className="w-3.5 h-3.5 text-amber-500" />
            Stage: {stageDef?.name ?? stageId}
          </span>
          {typeof timeLeft === 'number' && (
            <span className="inline-flex items-center gap-1 text-stone-600 dark:text-stone-300 tabular-nums">
              <Timer className="w-3.5 h-3.5" />
              {Math.floor(timeLeft / 60)}:{String(Math.max(0, Math.floor(timeLeft % 60))).padStart(2, '0')}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {fighters.map((f) => {
            const def = BRAWL_FIGHTERS_BY_ID[f.fId];
            return (
              <div
                key={f.id}
                className={`rounded-xl border p-3.5 space-y-2 ${
                  f.elim
                    ? 'border-stone-200 dark:border-stone-800 bg-stone-100/60 dark:bg-stone-950/40 opacity-55'
                    : f.isHuman
                      ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/25'
                      : 'border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-stone-900 dark:text-stone-100">
                      {f.isHuman ? session.nickname : f.name}
                    </div>
                    <div className="text-[11px] font-mono text-stone-500 dark:text-stone-400">
                      {def?.name ?? f.fId} · Team {f.team}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div
                      className={`text-lg font-extrabold ${
                        f.pct >= 120
                          ? 'text-rose-500'
                          : f.pct >= 70
                            ? 'text-amber-500'
                            : 'text-stone-900 dark:text-stone-100'
                      }`}
                    >
                      {f.hp !== undefined ? `${f.hp} HP` : `${f.pct}%`}
                    </div>
                    <div className="text-[10px] text-stone-500">{f.kos} KOs</div>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <div className="flex items-center gap-1">
                    {Array.from({ length: Math.min(5, Math.max(0, f.stocks)) }).map((_, i) => (
                      <span
                        key={i}
                        className={`inline-block w-2.5 h-2.5 rounded-full ${
                          f.isHuman ? 'bg-emerald-500' : 'bg-rose-500'
                        }`}
                      />
                    ))}
                    {f.stocks > 5 && <span className="text-stone-500">×{f.stocks}</span>}
                    {f.stocks <= 0 && <span className="text-stone-400">Eliminated</span>}
                  </div>
                  <span className="text-amber-600 dark:text-amber-400">Ult {f.ult ?? 0}%</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderHeistView = () => {
    const px = Number(data.px ?? 0);
    const pz = Number(data.pz ?? 0);
    const cops = Array.isArray(data.cops) ? (data.cops as [number, number][]) : [];
    const stars = Number(data.stars ?? 0);
    const cash = Number(data.cash ?? 0);
    const hp = Number(data.hp ?? 100);
    const maxHp = Math.max(1, Number(data.maxHp ?? 100));
    const armor = Number(data.armor ?? 0);
    const job = String(data.job ?? '');

    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
        <svg
          viewBox="-140 -140 280 280"
          className="w-full max-h-56 rounded-xl border border-stone-800 bg-stone-950"
          aria-label="Live Heist Pursuit Radar"
        >
          {[-90, -45, 0, 45, 90].map((v) => (
            <React.Fragment key={v}>
              <line x1={v} y1="-140" x2={v} y2="140" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
              <line x1="-140" y1={v} x2="140" y2={v} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
            </React.Fragment>
          ))}
          <circle cx="0" cy="0" r="115" fill="none" stroke="rgba(255,255,255,0.12)" strokeDasharray="4 4" />
          {cops.map(([cx, cz], i) => {
            const dx = Math.max(-130, Math.min(130, cx - px));
            const dz = Math.max(-130, Math.min(130, cz - pz));
            return (
              <g key={i} transform={`translate(${dx}, ${dz})`}>
                <circle r="5" fill="#ef4444" stroke="#3b82f6" strokeWidth="2" />
              </g>
            );
          })}
          <circle cx="0" cy="0" r="6" fill="#10b981" stroke="#ffffff" strokeWidth="1.8" />
        </svg>

        <div className="space-y-2.5 text-xs font-mono tabular-nums">
          <div className="flex items-center justify-between rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
            <span className="text-stone-500">Wanted Level</span>
            <span className="flex items-center gap-0.5 text-amber-500 font-bold">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star
                  key={i}
                  className={`w-3.5 h-3.5 ${i < stars ? 'fill-amber-400 text-amber-500' : 'text-stone-300 dark:text-stone-700'}`}
                />
              ))}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
              <div className="text-[10px] text-stone-500">Cash</div>
              <div className="font-bold text-emerald-600 dark:text-emerald-400">${cash.toLocaleString()}</div>
            </div>
            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
              <div className="text-[10px] text-stone-500">Score</div>
              <div className="font-bold text-stone-900 dark:text-stone-100">{Number(data.score ?? 0).toLocaleString()}</div>
            </div>
          </div>
          <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3 space-y-1.5">
            <div className="flex justify-between text-[11px]">
              <span className="inline-flex items-center gap-1 text-rose-500"><Heart className="w-3 h-3" /> HP</span>
              <span>{hp}/{maxHp} · Armor {armor}</span>
            </div>
            <div className="h-2 rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
              <div className="h-full bg-emerald-500 transition-all" style={{ width: `${Math.min(100, (hp / maxHp) * 100)}%` }} />
            </div>
            {Boolean(data.inVeh) && (
              <div className="inline-flex items-center gap-1 text-[11px] text-sky-600 dark:text-sky-400">
                <Car className="w-3 h-3" /> Driving {String(data.veh ?? 'Vehicle')}
              </div>
            )}
            {job && <div className="text-[11px] text-amber-600 dark:text-amber-400 truncate">Job: {job}</div>}
          </div>
        </div>
      </div>
    );
  };

  const renderStrikerView = () => {
    const mode = String(data.mode ?? 'duel');
    const p1 = Number(data.p1 ?? 0);
    const ai = Number(data.ai ?? 0);
    const p1Hist = Array.isArray(data.p1Hist) ? (data.p1Hist as string[]) : [];
    const aiHist = Array.isArray(data.aiHist) ? (data.aiHist as string[]) : [];
    const banner = String(data.banner ?? '');

    const dotClass = (res: string) => {
      if (res === 'goal') return 'bg-emerald-500 border-emerald-300';
      if (res === 'save' || res === 'miss') return 'bg-rose-500 border-rose-300';
      return 'bg-stone-700 border-stone-600';
    };

    return (
      <div className="space-y-3">
        {mode === 'duel' || mode === 'pass-and-play' ? (
          <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-950 text-white p-4 space-y-3 font-mono tabular-nums">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] text-emerald-400 uppercase">{session.nickname}</div>
                <div className="text-2xl font-bold">{p1}</div>
              </div>
              <div className="text-center text-xs text-stone-400">
                Round {Number(data.round ?? 1)} / {Number(data.maxRounds ?? 5)}
                {data.sd ? ' · Sudden Death' : ''}
              </div>
              <div className="text-right">
                <div className="text-[10px] text-sky-400 uppercase">{mode === 'pass-and-play' ? 'Player 2' : 'AI'}</div>
                <div className="text-2xl font-bold">{ai}</div>
              </div>
            </div>
            <div className="space-y-1.5 text-[11px]">
              <div className="flex items-center gap-2">
                <span className="w-12 text-stone-400">You</span>
                <div className="flex items-center gap-1.5">
                  {p1Hist.map((r, i) => (
                    <span key={i} className={`w-3.5 h-3.5 rounded-full border ${dotClass(r)}`} />
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-12 text-stone-400">{mode === 'pass-and-play' ? 'P2' : 'AI'}</span>
                <div className="flex items-center gap-1.5">
                  {aiHist.map((r, i) => (
                    <span key={i} className={`w-3.5 h-3.5 rounded-full border ${dotClass(r)}`} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2.5 font-mono text-xs tabular-nums">
            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
              <div className="text-[10px] text-stone-500">{mode === 'blitz' ? 'Blitz Goals' : 'Score'}</div>
              <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                {mode === 'blitz' ? Number(data.blitzGoals ?? 0) : Number(data.fkScore ?? 0)}
              </div>
            </div>
            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
              <div className="text-[10px] text-stone-500">{mode === 'blitz' ? 'Time Left' : 'Level / Lives'}</div>
              <div className="text-lg font-bold text-stone-900 dark:text-stone-100">
                {mode === 'blitz' ? `${Number(data.blitzLeft ?? 0)}s` : `Lv ${Number(data.fkLevel ?? 1)} · ${Number(data.fkLives ?? 3)}♥`}
              </div>
            </div>
            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
              <div className="text-[10px] text-stone-500">Last Shot</div>
              <div className="text-lg font-bold text-sky-600 dark:text-sky-400">{Number(data.speed ?? 0)} km/h</div>
            </div>
          </div>
        )}
        {banner && (
          <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs text-stone-700 dark:text-stone-300">
            {banner}
          </div>
        )}
      </div>
    );
  };

  const renderSkiView = () => {
    const pct = Math.max(0, Math.min(100, Number(data.pct ?? 0)));
    const trick = String(data.trick ?? '');
    return (
      <div className="space-y-3 font-mono text-xs tabular-nums">
        <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-stone-900 dark:text-stone-100">
              {String(data.mapName ?? data.mapId ?? 'Alpine Run')}
            </span>
            <span className="text-emerald-600 dark:text-emerald-400 font-bold">{pct}% Down Mountain</span>
          </div>
          <div className="h-3 rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
            <div className="h-full bg-sky-500 transition-all" style={{ width: `${pct}%` }} />
          </div>
          <div className="flex justify-between text-[11px] text-stone-500">
            <span>{Number(data.dist ?? 0)}m / {Number(data.len ?? 1100)}m</span>
            <span>Altitude: {Number(data.alt ?? 0)}m</span>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2">
          <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
            <div className="text-[10px] text-stone-500">Score</div>
            <div className="font-bold text-emerald-600 dark:text-emerald-400">{Number(data.score ?? 0).toLocaleString()}</div>
          </div>
          <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
            <div className="text-[10px] text-stone-500">Speed</div>
            <div className="font-bold text-stone-900 dark:text-stone-100">{Number(data.speed ?? 0)} km/h</div>
          </div>
          <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
            <div className="text-[10px] text-stone-500">Combo</div>
            <div className="font-bold text-amber-500">{Number(data.combo ?? 1)}x</div>
          </div>
          <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
            <div className="text-[10px] text-stone-500">Corks / Rails</div>
            <div className="font-bold text-sky-600 dark:text-sky-400">
              {Number(data.tricks ?? 0)} / {Number(data.rails ?? 0)}
            </div>
          </div>
        </div>

        {trick && (
          <div className="rounded-lg border border-amber-300/60 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Active Trick: {trick}</span>
          </div>
        )}
      </div>
    );
  };

  const renderSketchView = () => {
    const word = String(data.word ?? '');
    const strokes = Array.isArray(data.strokes)
      ? (data.strokes as { t: string; c: string; sz: number; d: string }[])
      : [];

    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs font-mono">
          <span className="rounded-md bg-stone-100 dark:bg-stone-800 px-2.5 py-1 font-bold text-stone-800 dark:text-stone-200">
            Prompt: &ldquo;{word}&rdquo;
          </span>
          <span className="text-stone-500 dark:text-stone-400 tabular-nums">
            {Number(data.count ?? strokes.length)} strokes
            {data.timed ? ` · ${Number(data.secLeft ?? 0)}s` : ''}
          </span>
        </div>

        <svg
          viewBox="0 0 1000 620"
          className="w-full rounded-xl border border-stone-200 dark:border-stone-700 bg-white shadow-inner"
          aria-label="Live Sketch Canvas"
        >
          {strokes.map((st, idx) => {
            const raw = String(st.d ?? '');
            const pipeIdx = raw.indexOf('|');
            const body = pipeIdx >= 0 ? raw.slice(pipeIdx + 1) : raw;
            const color = st.t === 'eraser' ? '#ffffff' : st.c || '#18181b';
            const width = Math.max(2, Number(st.sz ?? 8));

            if (body.startsWith('p:')) {
              const ptsRaw = body.slice(2).split(';').filter((seg) => /^\d+,\d+$/.test(seg));
              if (ptsRaw.length === 0) return null;
              return (
                <polyline
                  key={idx}
                  points={ptsRaw.join(' ')}
                  fill="none"
                  stroke={color}
                  strokeWidth={width}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            }
            if (body.startsWith('l:')) {
              const nums = body.slice(2).split(',').map(Number);
              if (nums.length < 4 || nums.some(Number.isNaN)) return null;
              return (
                <line
                  key={idx}
                  x1={nums[0]}
                  y1={nums[1]}
                  x2={nums[2]}
                  y2={nums[3]}
                  stroke={color}
                  strokeWidth={width}
                  strokeLinecap="round"
                />
              );
            }
            if (body.startsWith('r:')) {
              const nums = body.slice(2).split(',').map(Number);
              if (nums.length < 4 || nums.some(Number.isNaN)) return null;
              return (
                <rect
                  key={idx}
                  x={Math.min(nums[0], nums[2])}
                  y={Math.min(nums[1], nums[3])}
                  width={Math.abs(nums[2] - nums[0])}
                  height={Math.abs(nums[3] - nums[1])}
                  fill="none"
                  stroke={color}
                  strokeWidth={width}
                />
              );
            }
            if (body.startsWith('c:')) {
              const nums = body.slice(2).split(',').map(Number);
              if (nums.length < 4 || nums.some(Number.isNaN)) return null;
              const cx = (nums[0] + nums[2]) / 2;
              const cy = (nums[1] + nums[3]) / 2;
              return (
                <ellipse
                  key={idx}
                  cx={cx}
                  cy={cy}
                  rx={Math.abs(nums[2] - nums[0]) / 2}
                  ry={Math.abs(nums[3] - nums[1]) / 2}
                  fill="none"
                  stroke={color}
                  strokeWidth={width}
                />
              );
            }
            if (body.startsWith('f:')) {
              const nums = body.slice(2).split(',').map(Number);
              if (nums.length < 2 || nums.some(Number.isNaN)) return null;
              return (
                <g key={idx}>
                  <circle
                    cx={nums[0]}
                    cy={nums[1]}
                    r={28}
                    fill={color}
                    fillOpacity={0.28}
                    stroke={color}
                    strokeWidth={3}
                  />
                  <circle cx={nums[0]} cy={nums[1]} r={6} fill={color} />
                </g>
              );
            }
            return null;
          })}
        </svg>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                  isLive
                    ? 'bg-emerald-600 text-white'
                    : 'bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                }`}
              >
                {isLive ? 'LIVE SPECTATE' : 'ENDED'}
              </span>
              <span className="font-mono text-xs font-semibold text-stone-700 dark:text-stone-300">
                {GAME_TITLES[session.gameId]}
              </span>
              <span className="text-stone-400">·</span>
              <span className="font-mono text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                {formatAgeSec(session.updatedAtMs, nowMs)}
              </span>
            </div>
            <div className="font-display font-bold text-stone-900 dark:text-stone-100 text-base truncate">
              {session.nickname} <span className="text-stone-400 font-normal">vs</span> {session.opponentLabel}
            </div>
            <div className="text-xs text-stone-500 dark:text-stone-400 font-mono">
              {session.modeLabel} · {session.headline}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800"
            aria-label="Close live spectator"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {session.gameId === 'pool' && renderPoolView()}
        {session.gameId === 'referee' && renderRefereeView()}
        {session.gameId === 'drift' && renderDriftView()}
        {session.gameId === 'brawl' && renderBrawlView()}
        {session.gameId === 'heist' && renderHeistView()}
        {session.gameId === 'striker' && renderStrikerView()}
        {session.gameId === 'ski' && renderSkiView()}
        {session.gameId === 'sketch' && renderSketchView()}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-200/70 dark:border-stone-800/70 text-[11px] text-stone-500 dark:text-stone-400 font-mono">
          <span className="inline-flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Real-time Firestore spectator stream (~2s sync)
          </span>
          <span>UID: {session.uid.slice(0, 10)}…</span>
        </div>
      </div>
    </div>
  );
};
