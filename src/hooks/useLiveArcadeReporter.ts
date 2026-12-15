import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../firebase';
import {
  endLiveArcadeSession,
  generateLiveSessionId,
  syncLiveArcadeSession,
} from '../engine/adminService';
import type { AdminControlledGameId } from '../types/admin';

interface UseLiveArcadeReporterOptions {
  active: boolean;
  gameId: AdminControlledGameId;
  nickname?: string;
  modeLabel: string;
  opponentLabel: string;
  headline: string;
  resetKey?: string | number;
  getStatePayload: () => Record<string, unknown>;
}

/**
 * Throttled telemetry reporter for active singleplayer and bot games.
 * Publishes lightweight snapshots (>= 2.2s apart and only when state changes or heartbeat ages)
 * so administrators can spectate games live without impacting 60fps gameplay or Firestore quota.
 */
export function useLiveArcadeReporter({
  active,
  gameId,
  nickname,
  modeLabel,
  opponentLabel,
  headline,
  resetKey = '',
  getStatePayload,
}: UseLiveArcadeReporterOptions): void {
  const [authUid, setAuthUid] = useState<string | null>(() => auth.currentUser?.uid ?? null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setAuthUid(u?.uid ?? null);
    });
    return () => unsub();
  }, []);

  const latestRef = useRef({
    nickname,
    gameId,
    modeLabel,
    opponentLabel,
    headline,
    getStatePayload,
  });
  latestRef.current = {
    nickname,
    gameId,
    modeLabel,
    opponentLabel,
    headline,
    getStatePayload,
  };

  useEffect(() => {
    if (!active || !authUid) return;

    const currentAtStart = auth.currentUser;
    if (!currentAtStart || currentAtStart.uid !== authUid) return;

    const sessionId = generateLiveSessionId('LAS');
    const startedAtMs = Date.now();
    let lastJsonSent = '';
    let lastHeadlineSent = '';
    let lastSyncMs = 0;

    const pushSnapshot = (force = false) => {
      const currentUser = auth.currentUser;
      if (!currentUser || currentUser.uid !== authUid) return;
      const cur = latestRef.current;
      let serialized = '{}';
      try {
        serialized = JSON.stringify(cur.getStatePayload()).slice(0, 6000);
      } catch {
        serialized = '{}';
      }
      const now = Date.now();
      const changed = serialized !== lastJsonSent || cur.headline !== lastHeadlineSent;
      const heartbeatDue = now - lastSyncMs >= 16_000;
      if (!force && !changed && !heartbeatDue) return;

      lastJsonSent = serialized;
      lastHeadlineSent = cur.headline;
      lastSyncMs = now;

      void syncLiveArcadeSession(currentUser, {
        id: sessionId,
        nickname: cur.nickname,
        gameId: cur.gameId,
        modeLabel: cur.modeLabel,
        opponentLabel: cur.opponentLabel,
        headline: cur.headline,
        stateJson: serialized,
        startedAtMs,
      });
    };

    pushSnapshot(true);

    const intervalId = window.setInterval(() => {
      pushSnapshot(false);
    }, 2200);

    return () => {
      window.clearInterval(intervalId);
      const currentUser = auth.currentUser;
      if (currentUser && currentUser.uid === authUid) {
        const cur = latestRef.current;
        let finalJson = lastJsonSent;
        try {
          finalJson = JSON.stringify(cur.getStatePayload()).slice(0, 6000);
        } catch {
          // keep last snapshot
        }
        void endLiveArcadeSession(currentUser, sessionId, {
          headline: cur.headline,
          stateJson: finalJson,
        });
      }
    };
  }, [active, authUid, gameId, resetKey]);
}
