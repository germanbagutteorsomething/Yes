import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Award,
  Check,
  ChevronLeft,
  Clock,
  Copy,
  Crown,
  Flame,
  Globe,
  Link2,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Palette,
  PenTool,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { auth, signInGuestAnonymously } from '../firebase';
import { isBanActive } from '../engine/adminService';
import {
  isDefaultNickname,
  loadUserNickname,
  NICKNAME_CHANGED_EVENT,
  sanitizeRoomCode,
  saveUserNickname,
} from '../engine/onlineChessService';
import {
  advanceSketchTurn,
  buildSketchInviteUrl,
  claimDrawerBonusScore,
  clearSketchBoard,
  createSketchRoom,
  deleteSketchStroke,
  endSketchTurn,
  ensureDrawerWordChoices,
  fetchDrawerSecretForTurn,
  fetchSketchRoomById,
  joinSketchRoom,
  leaveSketchRoom,
  selectSketchWord,
  startSketchGame,
  submitSketchGuessOrMessage,
  submitSketchStroke,
  subscribeToOpenSketchLobby,
  subscribeToSketchMessages,
  subscribeToSketchPlayers,
  subscribeToSketchRoom,
  subscribeToSketchStrokes,
  updateMySketchNickname,
  revealSketchHintChar,
} from '../engine/onlineSketchService';
import {
  buildWordBlankMask,
  pickNextHintIndex,
  pickThreeWordChoices,
  SKETCH_PACK_LABELS,
} from '../data/sketchWords';
import { useFullscreen } from '../hooks/useFullscreen';
import type { BannedUserRecord } from '../types/admin';
import type {
  SketchMessage,
  SketchPlayer,
  SketchRoom,
  SketchStroke,
  SketchTool,
  SketchVisibility,
  SketchWordPack,
} from '../types/sketch';
import {
  ARCADE_UNLOCKABLES,
  type StoredArcadeState,
} from '../types/arcade';
import {
  isItemUnlocked,
  loadArcadeState,
  recordDailyProgress,
  unlockArcadeItem,
} from '../utils/arcadeProgress';
import { playSketchSound } from '../utils/sketchAudio';
import { loadSketchProgress, recordSketchProgress } from '../utils/storage';
import { SketchCanvasBoard, SKETCH_PRO_PACKS } from './SketchCanvasBoard';
import {
  StaffBadge,
  getStaffRowClasses,
  getStaffTileClasses,
} from './StaffBadge';
import { useLiveArcadeReporter } from '../hooks/useLiveArcadeReporter';
import { useStaffBadges } from '../hooks/useStaffBadges';

interface SketchGameWorkspaceProps {
  soundEnabled: boolean;
  initialOnlineRoomCode?: string | null;
  onClearInitialRoomCode?: () => void;
  onBackToHub?: () => void;
  onStatsChange?: () => void;
  publicLobbiesEnabled?: boolean;
  guestPlayEnabled?: boolean;
  multiplayerFrozen?: boolean;
  activeBan?: BannedUserRecord | null;
  adminNicknameOverride?: string;
}

type WorkspaceTab = 'online' | 'solo';

export const SketchGameWorkspace: React.FC<SketchGameWorkspaceProps> = ({
  soundEnabled,
  initialOnlineRoomCode = null,
  onClearInitialRoomCode,
  onBackToHub,
  onStatsChange,
  publicLobbiesEnabled = true,
  guestPlayEnabled = true,
  multiplayerFrozen = false,
  activeBan = null,
  adminNicknameOverride,
}) => {
  const { containerRef, isFullscreen, toggleFullscreen } = useFullscreen<HTMLDivElement>();

  const [tab, setTab] = useState<WorkspaceTab>('online');
  const [careerStats, setCareerStats] = useState(() => loadSketchProgress());

  // Firebase User & Identity
  const [user, setUser] = useState<User | null>(() => auth.currentUser);
  const staffBadges = useStaffBadges(user);
  const [authReady, setAuthReady] = useState<boolean>(Boolean(auth.currentUser));
  const [nickname, setNickname] = useState<string>(adminNicknameOverride || 'Artist');
  const [nickSavedToast, setNickSavedToast] = useState(false);

  // Lobby Creation / Join State
  const [visibility, setVisibility] = useState<SketchVisibility>('public');
  const [wordPack, setWordPack] = useState<SketchWordPack>('mixed');
  const [maxPlayers, setMaxPlayers] = useState<number>(6);
  const [totalRounds, setTotalRounds] = useState<number>(3);
  const [drawTimeSec, setDrawTimeSec] = useState<number>(75);
  const [joinCodeInput, setJoinCodeInput] = useState<string>('');
  const [openRooms, setOpenRooms] = useState<SketchRoom[]>([]);
  const [busy, setBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState<boolean>(false);

  // Active Multiplayer Room State
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [room, setRoom] = useState<SketchRoom | null>(null);
  const [players, setPlayers] = useState<SketchPlayer[]>([]);
  const [strokes, setStrokes] = useState<SketchStroke[]>([]);
  const [messages, setMessages] = useState<SketchMessage[]>([]);
  const [wordChoices, setWordChoices] = useState<string[]>([]);
  const [chosenWord, setChosenWord] = useState<string>('');
  const [revealedHintIndices, setRevealedHintIndices] = useState<number[]>([]);
  const [guessInput, setGuessInput] = useState<string>('');
  const [chatNotice, setChatNotice] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Coordination refs to guarantee single-fire automatic transitions
  const recentWordsRef = useRef<string[]>([]);
  const choosingTurnSeqRef = useRef<number>(-1);
  const pickedTurnSeqRef = useRef<number>(-1);
  const endedTurnSeqRef = useRef<number>(-1);
  const advancedTurnSeqRef = useRef<number>(-1);
  const creditedTurnRef = useRef<{ turnSeq: number; count: number }>({ turnSeq: -1, count: 0 });
  const recordedGameOverIdRef = useRef<string | null>(null);
  const recordedDrawnTurnRef = useRef<number>(-1);
  const strokeSeqRef = useRef<number>(0);
  const lastHintMilestoneRef = useRef<{ turnSeq: number; stage: number }>({ turnSeq: -1, stage: 0 });
  const prevPhaseRef = useRef<string>('');
  const lastSoundMsgIdRef = useRef<string>('');
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  // Solo Studio Practice State
  const [soloPack, setSoloPack] = useState<SketchWordPack>('mixed');
  const [soloPrompt, setSoloPrompt] = useState<string>(() => pickThreeWordChoices('mixed')[0] ?? 'lighthouse');
  const [soloStrokes, setSoloStrokes] = useState<SketchStroke[]>([]);
  const [soloClearSeq, setSoloClearSeq] = useState<number>(0);
  const [soloTimed, setSoloTimed] = useState<boolean>(false);
  const [soloSecondsLeft, setSoloSecondsLeft] = useState<number>(60);
  const [arcadeState, setArcadeState] = useState<StoredArcadeState>(() => loadArcadeState());
  const [inkPackNotice, setInkPackNotice] = useState<string>('');

  const { extraSketchColors, lockedSketchPacks } = useMemo(() => {
    const sketchShopItems = ARCADE_UNLOCKABLES.filter((u) => u.category === 'sketch-palette');
    const extra: string[] = [];
    const locked: { unlockId: string; label: string; costXp: number; previewColors: string[] }[] = [];
    for (const item of sketchShopItems) {
      const pack = SKETCH_PRO_PACKS[item.targetId];
      if (!pack) continue;
      if (isItemUnlocked(arcadeState, 'sketch-palette', item.targetId)) {
        extra.push(...pack.colors);
      } else {
        locked.push({
          unlockId: item.id,
          label: pack.label,
          costXp: item.costXp,
          previewColors: pack.colors.slice(0, 2),
        });
      }
    }
    return { extraSketchColors: extra, lockedSketchPacks: locked };
  }, [arcadeState]);

  const handleUnlockSketchPack = useCallback(
    (unlockId: string) => {
      const item = ARCADE_UNLOCKABLES.find((u) => u.id === unlockId);
      const res = unlockArcadeItem(unlockId);
      setArcadeState(res.state);
      if (res.ok && item) {
        setInkPackNotice(`Unlocked ${item.name}!`);
        onStatsChange?.();
      } else if (item) {
        setInkPackNotice(
          `Need ${item.costXp.toLocaleString()} XP for ${item.name} (you have ${res.state.xp.toLocaleString()} XP).`
        );
      }
    },
    [onStatsChange]
  );

  const bannedActive = isBanActive(activeBan);
  const effectiveMultiplayerBlocked = bannedActive || multiplayerFrozen;

  const soloTelemetryRef = useRef({
    soloPack,
    soloPrompt,
    soloTimed,
    soloSecondsLeft,
    soloStrokes,
  });
  soloTelemetryRef.current = {
    soloPack,
    soloPrompt,
    soloTimed,
    soloSecondsLeft,
    soloStrokes,
  };

  useLiveArcadeReporter({
    active: tab === 'solo',
    gameId: 'sketch',
    nickname: adminNicknameOverride || nickname,
    modeLabel: `Solo Studio · ${SKETCH_PACK_LABELS.find((p) => p.id === soloPack)?.label ?? soloPack}`,
    opponentLabel: soloTimed ? 'Timed Solo Sketch' : 'Free Draw Studio',
    headline: `"${soloPrompt}" · ${soloStrokes.length} strokes`,
    resetKey: `${soloClearSeq}-${soloPrompt}`,
    getStatePayload: () => {
      const snap = soloTelemetryRef.current;
      const recentStrokes = snap.soloStrokes.slice(-18).map((s) => ({
        t: s.tool,
        c: s.color,
        sz: s.size,
        d: s.data.slice(0, 180),
      }));
      return {
        pack: snap.soloPack,
        word: snap.soloPrompt,
        timed: snap.soloTimed,
        secLeft: snap.soloSecondsLeft,
        count: snap.soloStrokes.length,
        strokes: recentStrokes,
      };
    },
  });

  // Auth listener — reset active room cleanly if user signs out or switches UIDs
  const prevAuthUidRef = useRef<string | null>(null);
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      const nextUid = u?.uid ?? null;
      if (prevAuthUidRef.current && nextUid !== prevAuthUidRef.current) {
        setActiveRoomId(null);
        setRoom(null);
        setPlayers([]);
        setStrokes([]);
        setMessages([]);
        setWordChoices([]);
        setChosenWord('');
      }
      prevAuthUidRef.current = nextUid;
      setUser(u);
      setAuthReady(true);
      if (u) {
        const nick = await loadUserNickname(u);
        setNickname(
          adminNicknameOverride && !isDefaultNickname(adminNicknameOverride)
            ? adminNicknameOverride.trim()
            : nick
        );
      } else {
        setActiveRoomId(null);
        setRoom(null);
        setPlayers([]);
        setStrokes([]);
        setMessages([]);
      }
    });
    return () => unsub();
  }, [adminNicknameOverride]);

  useEffect(() => {
    if (adminNicknameOverride && adminNicknameOverride.trim()) {
      setNickname(adminNicknameOverride.trim());
    }
  }, [adminNicknameOverride]);

  useEffect(() => {
    const handleNickEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ nickname?: string }>).detail;
      if (detail?.nickname && detail.nickname.trim()) {
        setNickname(detail.nickname.trim());
      }
    };
    window.addEventListener(NICKNAME_CHANGED_EVENT, handleNickEvent);
    return () => window.removeEventListener(NICKNAME_CHANGED_EVENT, handleNickEvent);
  }, []);

  useEffect(() => {
    if (!publicLobbiesEnabled && visibility === 'public') {
      setVisibility('link');
    }
  }, [publicLobbiesEnabled, visibility]);

  // Fast local timer tick (never writes to Firestore)
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 250);
    return () => window.clearInterval(id);
  }, []);

  // Subscribe to open public lobby when not in a room
  useEffect(() => {
    if (!user || activeRoomId || !publicLobbiesEnabled) {
      setOpenRooms([]);
      return;
    }
    const unsub = subscribeToOpenSketchLobby(
      (rooms) => setOpenRooms(rooms),
      () => {}
    );
    return () => unsub();
  }, [activeRoomId, publicLobbiesEnabled, user]);

  // Handle incoming ?sketchRoom=CODE invite link
  useEffect(() => {
    if (!initialOnlineRoomCode || !authReady || !user || effectiveMultiplayerBlocked) return;
    const code = sanitizeRoomCode(initialOnlineRoomCode);
    if (code.length < 4) return;
    let cancelled = false;
    setTab('online');
    setBusy(true);
    setErrorMsg(null);
    void fetchSketchRoomById(code)
      .then(async (found) => {
        if (cancelled) return;
        onClearInitialRoomCode?.();
        if (!found) {
          setErrorMsg(`SketchRush room ${code} was not found or expired.`);
          return;
        }
        const joined = await joinSketchRoom(code, user, nickname);
        if (!cancelled) {
          setActiveRoomId(joined.id);
          setRoom(joined);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          onClearInitialRoomCode?.();
          setErrorMsg(err instanceof Error ? err.message : 'Unable to join room link.');
        }
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, effectiveMultiplayerBlocked, initialOnlineRoomCode, nickname, onClearInitialRoomCode, user]);

  // Subscribe to active room document
  useEffect(() => {
    if (!activeRoomId || !user) return;
    const unsubRoom = subscribeToSketchRoom(
      activeRoomId,
      (nextRoom) => {
        if (!nextRoom) {
          setErrorMsg('This SketchRush room has been closed.');
          setActiveRoomId(null);
          setRoom(null);
          setPlayers([]);
          setStrokes([]);
          setMessages([]);
          return;
        }
        setRoom(nextRoom);
      },
      () => {
        setErrorMsg('Lost connection to SketchRush room — please rejoin or try again.');
      }
    );

    return () => {
      unsubRoom();
    };
  }, [activeRoomId, user]);

  // Subscribe to players only once room exists and user is permitted (member or open room)
  const roomLoadedForActive = Boolean(room && room.id === activeRoomId);
  const isMemberOfActiveRoom = Boolean(
    roomLoadedForActive && user && room && room.playerUids.includes(user.uid)
  );
  const canListActivePlayers = Boolean(
    isMemberOfActiveRoom || (roomLoadedForActive && room?.status === 'open')
  );

  useEffect(() => {
    if (!activeRoomId || !user || !canListActivePlayers) {
      setPlayers([]);
      return;
    }
    const unsubPlayers = subscribeToSketchPlayers(activeRoomId, setPlayers, () => {});
    return () => unsubPlayers();
  }, [activeRoomId, canListActivePlayers, user]);

  // Subscribe to messages only while authenticated and listed in parent playerUids
  useEffect(() => {
    if (!activeRoomId || !user || !isMemberOfActiveRoom) {
      setMessages([]);
      return;
    }
    const unsubMsgs = subscribeToSketchMessages(activeRoomId, setMessages, () => {});
    return () => unsubMsgs();
  }, [activeRoomId, isMemberOfActiveRoom, user]);

  // Subscribe to strokes for current turnSeq only while listed in parent playerUids
  const currentTurnSeq = room?.turnSeq ?? 0;
  useEffect(() => {
    if (!activeRoomId || !user || !isMemberOfActiveRoom || currentTurnSeq <= 0) {
      setStrokes([]);
      return;
    }
    const unsub = subscribeToSketchStrokes(activeRoomId, currentTurnSeq, setStrokes, () => {});
    return () => unsub();
  }, [activeRoomId, currentTurnSeq, isMemberOfActiveRoom, user]);

  // Auto-scroll chat feed
  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
    const newest = messages[messages.length - 1];
    if (newest && newest.id !== lastSoundMsgIdRef.current) {
      lastSoundMsgIdRef.current = newest.id;
      if (newest.kind === 'correct' && newest.senderUid !== user?.uid) {
        playSketchSound('correct', soundEnabled);
      }
    }
  }, [messages, soundEnabled, user?.uid]);

  const isHost = Boolean(room && user && room.hostUid === user.uid);
  const isDrawer = Boolean(room && user && room.drawerUid === user.uid);
  const myPlayer = useMemo(
    () => players.find((p) => p.uid === user?.uid),
    [players, user?.uid]
  );
  const hasGuessedThisTurn = Boolean(room && user && room.guessedUids.includes(user.uid));
  const secondsRemaining = room
    ? Math.max(0, Math.ceil((room.turnEndsAtMs - nowMs) / 1000))
    : 0;

  // Keep active room player roster nickname synced if user changes Settings nickname mid-room
  useEffect(() => {
    const clean = nickname.trim();
    if (!room || !user || !myPlayer || !clean) return;
    if (myPlayer.nickname === clean) return;
    void updateMySketchNickname({
      roomId: room.id,
      user,
      player: myPlayer,
      nickname: clean,
    }).catch(() => {});
  }, [myPlayer, nickname, room, user]);

  // Reset coordination refs when switching or leaving rooms
  useEffect(() => {
    choosingTurnSeqRef.current = -1;
    pickedTurnSeqRef.current = -1;
    endedTurnSeqRef.current = -1;
    advancedTurnSeqRef.current = -1;
    recordedDrawnTurnRef.current = -1;
    creditedTurnRef.current = { turnSeq: -1, count: 0 };
    lastHintMilestoneRef.current = { turnSeq: -1, stage: 0 };
    prevPhaseRef.current = '';
  }, [activeRoomId]);

  // Reset turn-local secret state when turnSeq changes
  useEffect(() => {
    setWordChoices([]);
    setChosenWord('');
    setRevealedHintIndices([]);
    strokeSeqRef.current = 0;
    if (room) {
      creditedTurnRef.current = { turnSeq: room.turnSeq, count: 0 };
      lastHintMilestoneRef.current = { turnSeq: room.turnSeq, stage: 0 };
    }
  }, [room?.id, room?.turnSeq]);

  // Keep stroke sequence monotonic across mid-turn reloads
  useEffect(() => {
    if (!room || strokes.length === 0) return;
    let maxSeq = strokeSeqRef.current;
    for (const s of strokes) {
      if (s.turnSeq === room.turnSeq && s.seq > maxSeq) {
        maxSeq = s.seq;
      }
    }
    if (maxSeq > strokeSeqRef.current) {
      strokeSeqRef.current = Math.min(2000, maxSeq);
    }
  }, [room, strokes]);

  // Recover drawer's secret word if page reloaded mid-turn
  useEffect(() => {
    if (!room || !user || room.status !== 'active' || room.phase !== 'drawing') return;
    if (room.drawerUid !== user.uid || chosenWord) return;
    let cancelled = false;
    void fetchDrawerSecretForTurn(room.id, user, room.turnSeq)
      .then((sec) => {
        if (!cancelled && sec && sec.turnSeq === room.turnSeq && sec.chosenWord) {
          setChosenWord(sec.chosenWord);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [chosenWord, room, user]);

  // Phase sound transitions
  useEffect(() => {
    if (!room) return;
    if (room.phase !== prevPhaseRef.current) {
      if (room.phase === 'drawing') playSketchSound('round-start', soundEnabled);
      if (room.phase === 'round-end') playSketchSound('round-end', soundEnabled);
      if (room.phase === 'game-over') playSketchSound('victory', soundEnabled);
      prevPhaseRef.current = room.phase;
    }
  }, [room?.phase, soundEnabled]);

  // 1. Drawer initializes 3 word choices when entering 'choosing'
  useEffect(() => {
    if (!room || !user || room.status !== 'active' || room.phase !== 'choosing') return;
    if (room.drawerUid !== user.uid) return;
    if (choosingTurnSeqRef.current === room.turnSeq) return;
    const expectedTurnSeq = room.turnSeq;
    choosingTurnSeqRef.current = expectedTurnSeq;

    let cancelled = false;
    void ensureDrawerWordChoices(room, user, recentWordsRef.current)
      .then((secret) => {
        if (cancelled || !secret || secret.turnSeq !== expectedTurnSeq) return;
        setWordChoices(secret.wordChoices);
        if (secret.chosenWord) {
          setChosenWord(secret.chosenWord);
        }
      })
      .catch((err) => {
        if (!cancelled && choosingTurnSeqRef.current === expectedTurnSeq) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to generate word choices.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [room, user]);

  // 2. Drawer auto-picks first word if choosing timer hits 0; host skips AFK drawer after grace period
  useEffect(() => {
    if (!room || !user || room.status !== 'active' || room.phase !== 'choosing') return;
    if (!room.turnEndsAtMs || nowMs < room.turnEndsAtMs) return;

    if (
      room.drawerUid === user.uid &&
      wordChoices.length > 0 &&
      pickedTurnSeqRef.current !== room.turnSeq &&
      endedTurnSeqRef.current !== room.turnSeq
    ) {
      pickedTurnSeqRef.current = room.turnSeq;
      const autoWord = wordChoices[0];
      recentWordsRef.current = [autoWord, ...recentWordsRef.current].slice(0, 24);
      setChosenWord(autoWord);
      void selectSketchWord({
        room,
        user,
        word: autoWord,
        wordChoices,
      }).catch(() => {
        pickedTurnSeqRef.current = -1;
      });
      return;
    }

    if (
      room.hostUid === user.uid &&
      nowMs >= room.turnEndsAtMs + 3000 &&
      endedTurnSeqRef.current !== room.turnSeq
    ) {
      endedTurnSeqRef.current = room.turnSeq;
      void endSketchTurn({
        room,
        wordReveal: '(Timed Out)',
        reasonText: `${room.drawerName} took too long to pick a word`,
      }).catch(() => {
        endedTurnSeqRef.current = -1;
      });
    }
  }, [nowMs, room, user, wordChoices]);

  // 3. Drawer claims bonus points as guessers solve & records drawn word stat
  useEffect(() => {
    if (!room || !user || !myPlayer) return;
    if (room.status !== 'active' || room.phase !== 'drawing') return;
    if (room.drawerUid !== user.uid) return;

    const solvedCount = room.guessedUids.length;
    if (creditedTurnRef.current.turnSeq !== room.turnSeq) {
      creditedTurnRef.current = { turnSeq: room.turnSeq, count: 0 };
    }
    if (solvedCount > creditedTurnRef.current.count) {
      const newlySolved = solvedCount - creditedTurnRef.current.count;
      creditedTurnRef.current.count = solvedCount;
      playSketchSound('drawer-bonus', soundEnabled);
      void claimDrawerBonusScore({
        room,
        player: myPlayer,
        bonusPoints: newlySolved * 85,
      }).catch(() => {});

      if (recordedDrawnTurnRef.current !== room.turnSeq) {
        recordedDrawnTurnRef.current = room.turnSeq;
        setCareerStats(recordSketchProgress({ addWordsDrawn: 1 }));
        onStatsChange?.();
      }
    }
  }, [myPlayer, onStatsChange, room, soundEnabled, user]);

  // 4. Drawer reveals up to 2 progressive letter hints during drawing phase
  useEffect(() => {
    if (!room || !user || room.status !== 'active' || room.phase !== 'drawing') return;
    if (room.drawerUid !== user.uid || !chosenWord) return;
    const guesserSlots = Math.max(1, room.playerCount - 1);
    if (room.guessedUids.length >= guesserSlots) return;
    const totalMs = Math.max(1000, room.drawTimeSec * 1000);
    const msLeft = room.turnEndsAtMs - nowMs;
    if (msLeft <= 1500) return;
    const fracLeft = msLeft / totalMs;

    if (lastHintMilestoneRef.current.turnSeq !== room.turnSeq) {
      lastHintMilestoneRef.current = { turnSeq: room.turnSeq, stage: 0 };
    }
    const cleanLen = chosenWord.replace(/\s+/g, '').length;
    const targetStage = fracLeft <= 0.22 && cleanLen >= 5 ? 2 : fracLeft <= 0.5 && cleanLen >= 3 ? 1 : 0;

    if (targetStage > lastHintMilestoneRef.current.stage) {
      lastHintMilestoneRef.current.stage = targetStage;
      const nextIdx = pickNextHintIndex(chosenWord, revealedHintIndices);
      if (nextIdx !== null) {
        const updatedIndices = [...revealedHintIndices, nextIdx];
        setRevealedHintIndices(updatedIndices);
        const mask = buildWordBlankMask(chosenWord, updatedIndices);
        void revealSketchHintChar(room, mask).catch(() => {});
      }
    }
  }, [chosenWord, nowMs, revealedHintIndices, room, user]);

  // 5. End turn automatically when all non-drawer guessers solve OR timer reaches 0
  useEffect(() => {
    if (!room || !user || room.status !== 'active' || room.phase !== 'drawing') return;
    if (endedTurnSeqRef.current === room.turnSeq) return;

    const guesserSlots = Math.max(1, room.playerCount - 1);
    const allGuessed = room.guessedUids.length >= guesserSlots;
    const expired = room.turnEndsAtMs > 0 && nowMs >= room.turnEndsAtMs;
    if (!allGuessed && !expired) return;

    if (room.drawerUid === user.uid) {
      endedTurnSeqRef.current = room.turnSeq;
      const reveal = chosenWord || room.wordReveal || '(Word Hidden)';
      void endSketchTurn({
        room,
        wordReveal: reveal,
        reasonText: allGuessed
          ? `Everyone guessed "${reveal}"!`
          : `Time's up! Word was "${reveal}"`,
      }).catch(() => {
        endedTurnSeqRef.current = -1;
      });
    } else if (room.hostUid === user.uid && room.turnEndsAtMs > 0 && nowMs >= room.turnEndsAtMs + 2200) {
      endedTurnSeqRef.current = room.turnSeq;
      void endSketchTurn({
        room,
        wordReveal: room.wordReveal || '(Time Up)',
        reasonText: "Time's up!",
      }).catch(() => {
        endedTurnSeqRef.current = -1;
      });
    }
  }, [chosenWord, nowMs, room, user]);

  // 6. Auto-advance from 'round-end' after 5.5s (with drawer fallback if host tab lags)
  useEffect(() => {
    if (!room || !user || room.status !== 'active' || room.phase !== 'round-end') return;
    if (!room.turnEndsAtMs || nowMs < room.turnEndsAtMs) return;
    if (advancedTurnSeqRef.current === room.turnSeq) return;

    const hostInRoom = room.playerUids.includes(room.hostUid);
    const isController = hostInRoom
      ? user.uid === room.hostUid || (user.uid === room.drawerUid && nowMs >= room.turnEndsAtMs + 2500)
      : user.uid === room.drawerUid;
    if (!isController) return;

    advancedTurnSeqRef.current = room.turnSeq;
    void advanceSketchTurn({ room, players }).catch(() => {
      advancedTurnSeqRef.current = -1;
    });
  }, [nowMs, players, room, user]);

  // 7. Record career stats + Daily Challenges once on game-over
  useEffect(() => {
    if (!room || !user || room.phase !== 'game-over' || room.status !== 'finished') return;
    if (recordedGameOverIdRef.current === room.id) return;
    recordedGameOverIdRef.current = room.id;

    const won = room.winnerUid === user.uid;
    const score = myPlayer?.score ?? 0;
    setCareerStats(
      recordSketchProgress({
        addGamesPlayed: 1,
        addWins: won ? 1 : 0,
        score,
      })
    );
    if (won) {
      recordDailyProgress({ addSketchWins: 1, bonusXp: 35 });
    }
    onStatsChange?.();
  }, [myPlayer?.score, onStatsChange, room, user]);

  // Solo practice countdown
  useEffect(() => {
    if (tab !== 'solo' || !soloTimed) return;
    const id = window.setInterval(() => {
      setSoloSecondsLeft((prev) => {
        if (prev <= 1) {
          playSketchSound('round-end', soundEnabled);
          setSoloTimed(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [soloTimed, soundEnabled, tab]);

  const handleSaveNickname = async () => {
    if (!user) return;
    const cleaned = await saveUserNickname(user, nickname);
    setNickname(cleaned);
    setNickSavedToast(true);
    window.setTimeout(() => setNickSavedToast(false), 1800);
    if (room && myPlayer) {
      void updateMySketchNickname({
        roomId: room.id,
        user,
        player: myPlayer,
        nickname: cleaned,
      }).catch(() => {});
    }
  };

  const handleGuestSignIn = async () => {
    if (!guestPlayEnabled) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await signInGuestAnonymously();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start guest session.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRoom = async () => {
    if (!user || effectiveMultiplayerBlocked) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const created = await createSketchRoom({
        user,
        nickname,
        visibility: publicLobbiesEnabled ? visibility : 'link',
        wordPack,
        maxPlayers,
        totalRounds,
        drawTimeSec,
      });
      setActiveRoomId(created.id);
      setRoom(created);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create SketchRush room.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (codeOverride?: string) => {
    if (!user || effectiveMultiplayerBlocked) return;
    const code = sanitizeRoomCode(codeOverride ?? joinCodeInput);
    if (code.length < 4) {
      setErrorMsg('Enter a valid 6-character SketchRush room code.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const joined = await joinSketchRoom(code, user, nickname);
      setActiveRoomId(joined.id);
      setRoom(joined);
      setJoinCodeInput('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to join room.');
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveRoom = async () => {
    if (!room || !user) {
      setActiveRoomId(null);
      setRoom(null);
      setPlayers([]);
      setStrokes([]);
      setMessages([]);
      setWordChoices([]);
      setChosenWord('');
      return;
    }
    const currentRoom = room;
    const currentUser = user;
    const currentPlayers = players;
    const currentNick = nickname;

    // Detach listeners FIRST so subcollections never emit permission errors when removing our UID
    setActiveRoomId(null);
    setRoom(null);
    setPlayers([]);
    setStrokes([]);
    setMessages([]);
    setWordChoices([]);
    setChosenWord('');
    setBusy(true);
    try {
      await leaveSketchRoom({
        room: currentRoom,
        user: currentUser,
        players: currentPlayers,
        leavingName: currentNick,
      });
    } catch {
      // clean local exit regardless
    } finally {
      setBusy(false);
    }
  };

  const handleCopyInvite = async () => {
    if (!room) return;
    const url = buildSketchInviteUrl(room.id);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 1800);
    } catch {
      setErrorMsg(`Share room code: ${room.id}`);
    }
  };

  const handleStartRoom = async () => {
    if (!room || !isHost || players.length < 2 || room.playerCount < 2 || room.status !== 'open') return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await startSketchGame(room, players);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not start match.');
    } finally {
      setBusy(false);
    }
  };

  const handlePickWord = async (word: string) => {
    if (!room || !user || !isDrawer || room.phase !== 'choosing') return;
    if (pickedTurnSeqRef.current === room.turnSeq) return;
    pickedTurnSeqRef.current = room.turnSeq;
    recentWordsRef.current = [word, ...recentWordsRef.current].slice(0, 24);
    setChosenWord(word);
    try {
      await selectSketchWord({
        room,
        user,
        word,
        wordChoices,
      });
    } catch (err) {
      pickedTurnSeqRef.current = -1;
      setErrorMsg(err instanceof Error ? err.message : 'Unable to lock in word.');
    }
  };

  const handleCommitOnlineStroke = useCallback(
    (payload: { tool: SketchTool; color: string; size: number; data: string }) => {
      if (!room || !user || room.phase !== 'drawing' || room.drawerUid !== user.uid) return;
      const nextSeq = Math.min(2000, strokeSeqRef.current + 1);
      strokeSeqRef.current = nextSeq;
      void submitSketchStroke({
        roomId: room.id,
        user,
        turnSeq: room.turnSeq,
        seq: nextSeq,
        tool: payload.tool,
        color: payload.color,
        size: payload.size,
        data: payload.data,
      }).catch(() => {});
    },
    [room, user]
  );

  const myUndoableStroke = useMemo(() => {
    if (!room || !user || !isDrawer) return null;
    for (let i = strokes.length - 1; i >= 0; i--) {
      const s = strokes[i];
      if (s.turnSeq === room.turnSeq && s.authorUid === user.uid && s.data.startsWith(`@${room.clearSeq}|`)) {
        return s;
      }
    }
    return null;
  }, [isDrawer, room, strokes, user]);

  const handleUndoOnlineStroke = () => {
    if (!room || !myUndoableStroke) return;
    void deleteSketchStroke(room.id, myUndoableStroke.id).catch(() => {});
  };

  const handleClearOnlineBoard = () => {
    if (!room || !isDrawer || room.phase !== 'drawing') return;
    void clearSketchBoard(room).catch(() => {});
  };

  const handleSendGuess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room || !user || !guessInput.trim()) return;
    const text = guessInput;
    setGuessInput('');
    setChatNotice(null);

    try {
      const res = await submitSketchGuessOrMessage({
        room,
        user,
        player: myPlayer,
        nickname,
        rawText: text,
      });
      if (res.blockedSpoiler) {
        setChatNotice('Keep the secret word hidden until the round ends!');
        return;
      }
      if (res.matched) {
        playSketchSound('correct', soundEnabled);
        setChatNotice(`Spot on! +${res.points} pts`);
        setCareerStats(recordSketchProgress({ addWordsGuessed: 1 }));
        recordDailyProgress({ addSketchGuesses: 1, bonusXp: 15 });
        onStatsChange?.();
      } else {
        playSketchSound('message', soundEnabled);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send message.');
    }
  };

  const handlePlayAgainNewRoom = async () => {
    if (!user || !room) return;
    const oldSettings = {
      visibility: publicLobbiesEnabled ? room.visibility : 'link',
      wordPack: room.wordPack,
      maxPlayers: room.maxPlayers,
      totalRounds: room.totalRounds,
      drawTimeSec: room.drawTimeSec,
    };
    await handleLeaveRoom();
    if (effectiveMultiplayerBlocked) return;
    setBusy(true);
    try {
      const nextRoom = await createSketchRoom({
        user,
        nickname,
        ...oldSettings,
      });
      setActiveRoomId(nextRoom.id);
      setRoom(nextRoom);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create rematch room.');
    } finally {
      setBusy(false);
    }
  };

  // Solo Studio Handlers
  const handleCommitSoloStroke = (payload: {
    tool: SketchTool;
    color: string;
    size: number;
    data: string;
  }) => {
    const newStroke: SketchStroke = {
      id: `solo_${Date.now()}_${Math.random()}`,
      roomId: 'SOLO',
      authorUid: 'solo',
      turnSeq: 1,
      seq: soloStrokes.length + 1,
      tool: payload.tool,
      color: payload.color,
      size: payload.size,
      data: payload.data,
      createdAtMs: Date.now(),
    };
    setSoloStrokes((prev) => [...prev, newStroke]);
  };

  const handleNextSoloPrompt = (startTimer = false) => {
    const next = pickThreeWordChoices(soloPack, [soloPrompt])[0] || 'castle';
    setSoloPrompt(next);
    setSoloClearSeq((c) => c + 1);
    setSoloStrokes([]);
    if (startTimer) {
      setSoloSecondsLeft(60);
      setSoloTimed(true);
      playSketchSound('round-start', soundEnabled);
    }
  };

  return (
    <div
      ref={containerRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 h-[100dvh] w-screen overflow-y-auto bg-stone-50 dark:bg-stone-950 p-3 sm:p-6 space-y-5'
          : 'space-y-5'
      }
    >
      {/* Top Studio Header */}
      <div className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161614] px-4 py-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {onBackToHub && (
            <button
              type="button"
              onClick={() => {
                if (activeRoomId) {
                  void handleLeaveRoom().then(() => onBackToHub());
                } else {
                  onBackToHub();
                }
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-stone-200 dark:border-stone-700 px-2.5 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Hub</span>
            </button>
          )}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <Palette className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100 truncate">
                SketchRush Online
              </h1>
              <p className="text-xs font-mono text-stone-500 dark:text-stone-400 tabular-nums truncate">
                {careerStats.wordsGuessed} guessed · {careerStats.wins} wins · Best{' '}
                {careerStats.bestScore.toLocaleString()} pts
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!activeRoomId && (
            <div className="inline-flex rounded-xl bg-stone-100 dark:bg-stone-900 p-1 border border-stone-200/70 dark:border-stone-800">
              <button
                type="button"
                onClick={() => setTab('online')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  tab === 'online'
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                <Users className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Online Party</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('solo')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  tab === 'solo'
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Solo Sketch</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 dark:border-stone-700 px-2.5 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{isFullscreen ? 'Exit Full' : 'Fullscreen'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs font-semibold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* SOLO SKETCH PRACTICE MODE */}
      {tab === 'solo' && !activeRoomId && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-9 space-y-3">
            <div className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161614] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  Solo Prompt Challenge
                </div>
                <div className="font-display text-xl sm:text-2xl font-bold tracking-wide text-emerald-700 dark:text-emerald-400 uppercase">
                  {soloPrompt}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {soloTimed && (
                  <div className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 px-3 py-1.5 font-mono text-sm font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                    <Clock className="w-4 h-4" aria-hidden="true" />
                    <span>{soloSecondsLeft}s</span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => handleNextSoloPrompt(false)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>New Prompt</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleNextSoloPrompt(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                >
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>60s Sprint</span>
                </button>
              </div>
            </div>

            <SketchCanvasBoard
              canDraw
              strokes={soloStrokes}
              clearSeq={soloClearSeq}
              turnSeq={1}
              onCommitStroke={handleCommitSoloStroke}
              onUndoStroke={() => setSoloStrokes((prev) => prev.slice(0, -1))}
              onClearBoard={() => {
                setSoloClearSeq((c) => c + 1);
                setSoloStrokes([]);
              }}
              onSavePng={() => {
                setCareerStats(recordSketchProgress({ addSoloSketches: 1 }));
                onStatsChange?.();
              }}
              canUndo={soloStrokes.some((s) => s.data.startsWith(`@${soloClearSeq}|`))}
              extraColors={extraSketchColors}
              lockedPacks={lockedSketchPacks}
              onUnlockPack={handleUnlockSketchPack}
            />
            {inkPackNotice && (
              <div className="text-xs font-medium text-amber-600 dark:text-amber-300">
                {inkPackNotice}
              </div>
            )}
          </div>

          <aside className="lg:col-span-3 rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161614] p-4 space-y-4">
            <div>
              <h2 className="font-display text-base font-bold text-stone-900 dark:text-stone-100">
                Word Pack
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Warm up your brushwork or export PNG artwork anytime.
              </p>
            </div>
            <div className="space-y-1.5">
              {SKETCH_PACK_LABELS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSoloPack(p.id);
                    const next = pickThreeWordChoices(p.id)[0] || 'castle';
                    setSoloPrompt(next);
                  }}
                  className={`w-full text-left rounded-xl px-3 py-2 border transition-colors ${
                    soloPack === p.id
                      ? 'border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/30 text-stone-900 dark:text-stone-100'
                      : 'border-stone-200/70 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-900'
                  }`}
                >
                  <div className="text-xs font-semibold">{p.label}</div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400">{p.description}</div>
                </button>
              ))}
            </div>
          </aside>
        </div>
      )}

      {/* ONLINE PARTY LOBBY VIEW */}
      {tab === 'online' && !activeRoomId && (
        <div className="space-y-5">
          {effectiveMultiplayerBlocked ? (
            <div className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-6 text-center space-y-2">
              <Lock className="w-6 h-6 mx-auto text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                {bannedActive ? 'Online Play Restricted' : 'Online Rooms Temporarily Paused'}
              </h2>
              <p className="text-xs text-stone-600 dark:text-stone-400 max-w-md mx-auto">
                {bannedActive
                  ? activeBan?.reason || 'Multiplayer access has been suspended for this account.'
                  : 'Admins have temporarily paused new online rooms. You can still draw in Solo Sketch mode!'}
              </p>
              <button
                type="button"
                onClick={() => setTab('solo')}
                className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors"
              >
                Open Solo Sketch Studio
              </button>
            </div>
          ) : !user ? (
            <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161614] p-7 text-center space-y-3">
              <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                Sign in to Host or Join Live Rooms
              </h2>
              <p className="text-xs text-stone-600 dark:text-stone-400 max-w-md mx-auto">
                Connect as a guest or Google player to draw and guess live with friends.
              </p>
              {guestPlayEnabled && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGuestSignIn}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50 transition-colors"
                >
                  {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                  <span>Continue as Guest Artist</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left Column: Host Room Config */}
              <div className="lg:col-span-6 rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161614] p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                      Host a SketchRush Party
                    </h2>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      2–8 players · Live drawing canvas &amp; secret word guessing
                    </p>
                  </div>
                </div>

                {/* Artist Nickname */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="sketch-nick-input"
                    className="block text-xs font-semibold text-stone-700 dark:text-stone-300"
                  >
                    Your Studio Nickname
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="sketch-nick-input"
                      type="text"
                      maxLength={24}
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      className="flex-1 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                    <button
                      type="button"
                      onClick={handleSaveNickname}
                      className="rounded-xl border border-stone-200 dark:border-stone-700 px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap"
                    >
                      {nickSavedToast ? 'Saved!' : 'Save'}
                    </button>
                  </div>
                </div>

                {/* Room Visibility */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!publicLobbiesEnabled}
                    onClick={() => setVisibility('public')}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                      visibility === 'public'
                        ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                        : 'border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400'
                    } disabled:opacity-45`}
                  >
                    <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Public Lobby</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibility('link')}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                      visibility === 'link'
                        ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                        : 'border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Friends Invite Only</span>
                  </button>
                </div>

                {/* Settings Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-stone-500 dark:text-stone-400 uppercase tracking-wider">
                      Max Players
                    </label>
                    <select
                      value={maxPlayers}
                      onChange={(e) => setMaxPlayers(Number(e.target.value))}
                      className="w-full rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs font-semibold text-stone-900 dark:text-stone-100"
                    >
                      {[3, 4, 6, 8].map((n) => (
                        <option key={n} value={n}>
                          {n} Players
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-stone-500 dark:text-stone-400 uppercase tracking-wider">
                      Rounds
                    </label>
                    <select
                      value={totalRounds}
                      onChange={(e) => setTotalRounds(Number(e.target.value))}
                      className="w-full rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs font-semibold text-stone-900 dark:text-stone-100"
                    >
                      {[2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>
                          {n} Rounds
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-stone-500 dark:text-stone-400 uppercase tracking-wider">
                      Draw Time
                    </label>
                    <select
                      value={drawTimeSec}
                      onChange={(e) => setDrawTimeSec(Number(e.target.value))}
                      className="w-full rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs font-semibold text-stone-900 dark:text-stone-100"
                    >
                      {[45, 60, 75, 90, 120].map((s) => (
                        <option key={s} value={s}>
                          {s}s / turn
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Word Pack */}
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-semibold text-stone-500 dark:text-stone-400 uppercase tracking-wider">
                    Word Pack
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {SKETCH_PACK_LABELS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setWordPack(p.id)}
                        className={`rounded-xl border px-2.5 py-2 text-left transition-colors ${
                          wordPack === p.id
                            ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 text-stone-900 dark:text-stone-100'
                            : 'border-stone-200/80 dark:border-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-50 dark:hover:bg-stone-900'
                        }`}
                      >
                        <div className="text-xs font-semibold truncate">{p.label}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCreateRoom}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 py-3 px-4 text-sm font-semibold text-white disabled:opacity-50 transition-colors"
                >
                  {busy ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>Create SketchRush Room</span>
                </button>
              </div>

              {/* Right Column: Join Code & Open Public Rooms */}
              <div className="lg:col-span-6 space-y-5">
                <div className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161614] p-5 space-y-3">
                  <h2 className="font-display text-base font-bold text-stone-900 dark:text-stone-100">
                    Join by Room Code
                  </h2>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={12}
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      placeholder="Enter 6-letter room code (e.g. A7K9P2)"
                      className="flex-1 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2.5 font-mono text-sm uppercase text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                    <button
                      type="button"
                      disabled={busy || joinCodeInput.trim().length < 4}
                      onClick={() => handleJoinRoom()}
                      className="rounded-xl bg-stone-900 dark:bg-stone-100 hover:bg-emerald-700 dark:hover:bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-white dark:text-stone-900 dark:hover:text-white disabled:opacity-45 transition-colors whitespace-nowrap"
                    >
                      Join Room
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161614] overflow-hidden">
                  <div className="flex items-center justify-between gap-2 px-5 py-4 border-b border-stone-200/70 dark:border-stone-800/70">
                    <div className="flex items-center gap-2">
                      <Globe className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      <h2 className="font-display text-base font-bold text-stone-900 dark:text-stone-100">
                        Open Public Studios
                      </h2>
                    </div>
                    <span className="font-mono text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                      {openRooms.length} live
                    </span>
                  </div>

                  {!publicLobbiesEnabled ? (
                    <div className="p-6 text-center text-xs text-stone-500 dark:text-stone-400">
                      Public lobbies are currently paused by admin. Create an invite-only room or join via room code!
                    </div>
                  ) : openRooms.length === 0 ? (
                    <div className="p-6 text-center text-xs text-stone-500 dark:text-stone-400">
                      No open public rooms right now — create one on the left and invite friends!
                    </div>
                  ) : (
                    <div className="divide-y divide-stone-200/70 dark:divide-stone-800/70 max-h-[320px] overflow-y-auto">
                      {openRooms.map((r) => {
                        const hostBadge = r.hostUid ? staffBadges.get(r.hostUid) ?? null : null;
                        return (
                        <div
                          key={r.id}
                          className={`flex items-center justify-between gap-3 px-5 py-3.5 transition-colors ${
                            hostBadge
                              ? `${getStaffRowClasses(hostBadge)}`
                              : 'hover:bg-stone-50 dark:hover:bg-stone-900/40'
                          }`}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                                {r.hostName}&apos;s Room
                              </span>
                              <StaffBadge badge={hostBadge} size="xs" />
                              <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                {r.id}
                              </span>
                            </div>
                            <div className="text-xs font-mono text-stone-500 dark:text-stone-400 tabular-nums">
                              {r.playerCount}/{r.maxPlayers} players · {r.totalRounds} rounds · {r.drawTimeSec}s ·{' '}
                              {r.wordPack}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleJoinRoom(r.id)}
                            className="rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                          >
                            Join
                          </button>
                        </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ACTIVE MULTIPLAYER ROOM STAGE */}
      {room && user && (
        <div className="space-y-4">
          {/* Top Room HUD */}
          <div className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161614] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-2 rounded-xl bg-stone-100 dark:bg-stone-900 px-3 py-1.5 font-mono text-xs font-bold text-stone-900 dark:text-stone-100">
                <span>ROOM {room.id}</span>
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  {copiedInvite ? (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{copiedInvite ? 'Copied' : 'Invite'}</span>
                </button>
              </div>

              <div className="font-mono text-xs font-semibold text-stone-600 dark:text-stone-300 tabular-nums">
                Round {room.currentRound}/{room.totalRounds}
              </div>

              {(room.phase === 'choosing' || room.phase === 'drawing' || room.phase === 'round-end') && (
                <div
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1 font-mono text-sm font-bold tabular-nums ${
                    secondsRemaining <= 10 && room.phase === 'drawing'
                      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{secondsRemaining}s</span>
                </div>
              )}
            </div>

            {/* Word Hint / Secret Word Center Banner */}
            <div className="flex-1 text-center min-w-[200px]">
              {room.phase === 'lobby' && (
                <span className="text-xs font-semibold text-stone-600 dark:text-stone-300">
                  {room.lastStatusText}
                </span>
              )}
              {room.phase === 'choosing' && (
                <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                  {isDrawer
                    ? 'Pick one of your 3 secret words to draw!'
                    : `${room.drawerName} is picking a secret word...`}
                </span>
              )}
              {room.phase === 'drawing' && (
                <div className="inline-flex flex-col items-center">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    {isDrawer
                      ? 'Your Secret Word'
                      : hasGuessedThisTurn
                      ? 'Solved!'
                      : `${room.drawerName} is drawing`}
                  </span>
                  <span className="font-mono text-base sm:text-lg font-bold tracking-[0.18em] text-stone-900 dark:text-stone-100 uppercase">
                    {isDrawer && chosenWord
                      ? chosenWord
                      : room.wordHint || '_ '.repeat(Math.max(1, room.wordLength))}
                  </span>
                </div>
              )}
              {room.phase === 'round-end' && (
                <div className="text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-400">
                  The word was: <span className="uppercase">{room.wordReveal}</span>
                </div>
              )}
              {room.phase === 'game-over' && (
                <div className="text-xs sm:text-sm font-bold text-amber-600 dark:text-amber-400">
                  Winner: {room.winnerName}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleLeaveRoom}
              className="rounded-xl border border-rose-200 dark:border-rose-900/60 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors whitespace-nowrap"
            >
              Leave Room
            </button>
          </div>

          {/* 3-Column Active Game Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left: Players & Scores */}
            <aside className="lg:col-span-3 rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161614] overflow-hidden order-2 lg:order-1">
              <div className="flex items-center justify-between px-4 py-3 border-b border-stone-200/70 dark:border-stone-800/70">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  Players ({players.length}/{room.maxPlayers})
                </span>
                <Trophy className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
              </div>

              <div className="divide-y divide-stone-200/70 dark:divide-stone-800/70">
                {players.map((p, idx) => {
                  const pIsDrawer = room.drawerUid === p.uid && room.status === 'active';
                  const pGuessed = room.guessedUids.includes(p.uid);
                  const isMe = p.uid === user.uid;
                  const pBadge = p.uid ? staffBadges.get(p.uid) ?? null : null;
                  return (
                    <div
                      key={p.uid}
                      className={`px-4 py-2.5 flex items-center justify-between gap-2 ${
                        pGuessed
                          ? 'bg-emerald-50/60 dark:bg-emerald-950/20'
                          : pBadge
                            ? getStaffRowClasses(pBadge)
                            : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-xs font-bold text-stone-400 w-4 shrink-0 tabular-nums">
                          #{idx + 1}
                        </span>
                        <span
                          className="h-3 w-3 rounded-full shrink-0 border border-black/15"
                          style={{ backgroundColor: p.avatarColor }}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1 text-xs font-semibold text-stone-900 dark:text-stone-100">
                            <span className="truncate">{p.nickname}</span>
                            <StaffBadge badge={pBadge} size="xs" />
                            {isMe && <span className="text-[10px] text-stone-400">(you)</span>}
                            {p.uid === room.hostUid && (
                              <Crown className="w-3 h-3 text-amber-500 shrink-0" aria-label="Host" />
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-[11px] font-mono text-stone-500 dark:text-stone-400 tabular-nums">
                            {pIsDrawer && (
                              <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-semibold">
                                <PenTool className="w-2.5 h-2.5" aria-hidden="true" />
                                Drawing
                              </span>
                            )}
                            {pGuessed && (
                              <span className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400 font-semibold">
                                <Check className="w-2.5 h-2.5" aria-hidden="true" />
                                Guessed
                              </span>
                            )}
                            {p.streak >= 2 && (
                              <span className="inline-flex items-center gap-0.5 text-orange-600 dark:text-orange-400">
                                <Flame className="w-2.5 h-2.5" aria-hidden="true" />
                                {p.streak}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0 font-mono tabular-nums">
                        <div className="text-sm font-bold text-stone-900 dark:text-stone-100">
                          {p.score}
                        </div>
                        {p.roundDelta > 0 && room.phase === 'round-end' && (
                          <div className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                            +{p.roundDelta}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </aside>

            {/* Center: Drawing Canvas + Phase Overlays */}
            <div className="lg:col-span-6 relative order-1 lg:order-2">
              <SketchCanvasBoard
                canDraw={room.phase === 'drawing' && isDrawer}
                strokes={strokes}
                clearSeq={room.clearSeq}
                turnSeq={room.turnSeq}
                onCommitStroke={handleCommitOnlineStroke}
                onUndoStroke={handleUndoOnlineStroke}
                onClearBoard={handleClearOnlineBoard}
                onSavePng={() => {
                  setCareerStats(recordSketchProgress({ addSoloSketches: 1 }));
                  onStatsChange?.();
                }}
                canUndo={Boolean(myUndoableStroke)}
                extraColors={extraSketchColors}
                lockedPacks={lockedSketchPacks}
                onUnlockPack={handleUnlockSketchPack}
                statusBanner={
                  room.phase === 'drawing' && !isDrawer
                    ? hasGuessedThisTurn
                      ? 'You guessed it! Cheer others on in chat'
                      : `Guess ${room.drawerName}'s drawing in the chat box!`
                    : null
                }
              />

              {/* Lobby Overlay */}
              {room.phase === 'lobby' && (
                <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-stone-950/65 backdrop-blur-xs rounded-2xl">
                  <div className="w-full max-w-md rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161614] p-6 text-center space-y-4 shadow-xl">
                    <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 mx-auto">
                      <Users className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="space-y-1">
                      <h2 className="font-display text-xl font-bold text-stone-900 dark:text-stone-100">
                        Studio Lobby · {room.id}
                      </h2>
                      <p className="text-xs text-stone-600 dark:text-stone-400">
                        {players.length}/{room.maxPlayers} players ready · {room.totalRounds} rounds ·{' '}
                        {room.drawTimeSec}s draw timer
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleCopyInvite}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-stone-200 dark:border-stone-700 px-4 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{copiedInvite ? 'Invite Link Copied!' : 'Copy Friend Invite Link'}</span>
                    </button>

                    {isHost ? (
                      <button
                        type="button"
                        disabled={busy || players.length < 2 || room.playerCount < 2}
                        onClick={handleStartRoom}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 py-3 px-4 text-sm font-semibold text-white disabled:opacity-45 transition-colors"
                      >
                        <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                        <span>
                          {players.length < 2 || room.playerCount < 2
                            ? 'Waiting for 2+ Players...'
                            : `Start SketchRush (${players.length} Players)`}
                        </span>
                      </button>
                    ) : (
                      <div className="text-xs font-medium text-stone-500 dark:text-stone-400 py-1">
                        Waiting for host ({room.hostName}) to start the game...
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Choosing Word Overlay */}
              {room.phase === 'choosing' && (
                <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-stone-950/65 backdrop-blur-xs rounded-2xl">
                  <div className="w-full max-w-md rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161614] p-6 text-center space-y-4 shadow-xl">
                    {isDrawer ? (
                      <>
                        <div className="space-y-1">
                          <div className="text-xs font-mono font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 tabular-nums">
                            Your Turn · {secondsRemaining}s
                          </div>
                          <h2 className="font-display text-xl font-bold text-stone-900 dark:text-stone-100">
                            Choose a Word to Draw
                          </h2>
                        </div>
                        {wordChoices.length === 0 ? (
                          <div className="py-4 flex justify-center">
                            <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 gap-2.5">
                            {wordChoices.map((w) => (
                              <button
                                key={w}
                                type="button"
                                onClick={() => handlePickWord(w)}
                                className="rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 hover:border-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 px-4 py-3 text-sm font-bold uppercase tracking-wide text-stone-900 dark:text-stone-100 transition-colors"
                              >
                                {w}
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="space-y-2 py-2">
                        <PenTool className="w-8 h-8 mx-auto text-amber-500" aria-hidden="true" />
                        <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                          {room.drawerName} is choosing a word...
                        </h2>
                        <p className="text-xs font-mono text-stone-500 dark:text-stone-400 tabular-nums">
                          Starting in {secondsRemaining}s
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Round End Summary Overlay */}
              {room.phase === 'round-end' && (
                <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-stone-950/60 backdrop-blur-xs rounded-2xl">
                  <div className="w-full max-w-md rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161614] p-6 text-center space-y-4 shadow-xl">
                    <div className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Turn Complete
                    </div>
                    <div className="font-display text-2xl font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                      {room.wordReveal || 'Round Finished'}
                    </div>
                    <p className="text-xs text-stone-600 dark:text-stone-400">
                      {room.lastStatusText}
                    </p>
                    <div className="font-mono text-xs font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                      Next turn in {secondsRemaining}s...
                    </div>
                  </div>
                </div>
              )}

              {/* Game Over Podium Overlay */}
              {room.phase === 'game-over' && (
                <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-stone-950/70 backdrop-blur-xs rounded-2xl">
                  <div className="w-full max-w-md rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161614] p-6 text-center space-y-4 shadow-xl">
                    <Award className="w-10 h-10 mx-auto text-amber-500" aria-hidden="true" />
                    <div className="space-y-1">
                      <h2 className="font-display text-2xl font-bold text-stone-900 dark:text-stone-100">
                        {room.status === 'aborted' ? 'Room Closed' : `${room.winnerName} Wins!`}
                      </h2>
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        Final Studio Standings
                      </p>
                    </div>

                    <div className="divide-y divide-stone-200/70 dark:divide-stone-800/70 rounded-xl border border-stone-200 dark:border-stone-800 text-left overflow-hidden">
                      {players.slice(0, 5).map((p, idx) => {
                        const pBadge = p.uid ? staffBadges.get(p.uid) ?? null : null;
                        return (
                        <div
                          key={p.uid}
                          className={`flex items-center justify-between gap-2 px-3.5 py-2 text-xs ${
                            pBadge ? getStaffRowClasses(pBadge) : ''
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                              #{idx + 1} {p.nickname}
                            </span>
                            <StaffBadge badge={pBadge} size="xs" />
                          </div>
                          <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                            {p.score} pts
                          </span>
                        </div>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handlePlayAgainNewRoom}
                        className="flex-1 rounded-xl bg-emerald-700 hover:bg-emerald-800 py-2.5 px-4 text-xs font-semibold text-white transition-colors"
                      >
                        Host Rematch Room
                      </button>
                      <button
                        type="button"
                        onClick={handleLeaveRoom}
                        className="rounded-xl border border-stone-200 dark:border-stone-700 py-2.5 px-4 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                      >
                        Lobby
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Right: Live Guess & Chat Stream */}
            <aside className="lg:col-span-3 rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161614] flex flex-col h-[420px] lg:h-[520px] overflow-hidden order-3">
              <div className="px-4 py-3 border-b border-stone-200/70 dark:border-stone-800/70 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  Guesses &amp; Chat
                </span>
                <span className="font-mono text-[11px] text-stone-400 tabular-nums">
                  {room.guessedUids.length}/{Math.max(1, room.playerCount - 1)} solved
                </span>
              </div>

              <div ref={chatScrollRef} className="flex-1 overflow-y-auto p-3 space-y-1.5 text-xs">
                {messages.length === 0 && (
                  <p className="text-center text-stone-400 py-6">
                    Type your guesses below as soon as drawing begins!
                  </p>
                )}
                {messages.map((m) => {
                  const senderBadge =
                    m.kind === 'chat' && m.senderUid
                      ? staffBadges.get(m.senderUid) ?? null
                      : null;
                  return (
                  <div
                    key={m.id}
                    className={`rounded-lg px-2.5 py-1.5 leading-snug break-words ${
                      m.kind === 'correct'
                        ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-semibold'
                        : m.kind === 'system'
                        ? 'text-stone-500 dark:text-stone-400 italic'
                        : senderBadge
                        ? `border ${getStaffTileClasses(senderBadge)} text-stone-900 dark:text-stone-100`
                        : 'bg-stone-50 dark:bg-stone-900/60 text-stone-800 dark:text-stone-200'
                    }`}
                  >
                    {m.kind === 'chat' ? (
                      <>
                        <span className="inline-flex items-center gap-1 mr-1 align-middle">
                          <span className="font-bold text-stone-900 dark:text-stone-100">
                            {m.senderUid && user?.uid === m.senderUid
                              ? nickname.trim() || m.senderName
                              : m.senderName}
                          </span>
                          <StaffBadge badge={senderBadge} size="xs" />
                          <span className="font-bold text-stone-900 dark:text-stone-100">:</span>
                        </span>
                        <span>{m.text}</span>
                      </>
                    ) : (
                      <span>{m.text}</span>
                    )}
                  </div>
                  );
                })}
              </div>

              {chatNotice && (
                <div className="px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/40 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 border-t border-emerald-200/60 dark:border-emerald-900/50">
                  {chatNotice}
                </div>
              )}

              <form
                onSubmit={handleSendGuess}
                className="p-2.5 border-t border-stone-200/70 dark:border-stone-800/70 flex items-center gap-1.5"
              >
                <input
                  type="text"
                  maxLength={120}
                  disabled={room.phase === 'drawing' && isDrawer}
                  value={guessInput}
                  onChange={(e) => setGuessInput(e.target.value)}
                  placeholder={
                    room.phase === 'drawing' && isDrawer
                      ? 'You are drawing!'
                      : room.phase === 'drawing' && !hasGuessedThisTurn
                      ? 'Type your guess here...'
                      : 'Send chat message...'
                  }
                  className="flex-1 min-w-0 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 disabled:opacity-55 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <button
                  type="submit"
                  disabled={!guessInput.trim() || (room.phase === 'drawing' && isDrawer)}
                  aria-label="Send guess"
                  className="rounded-xl bg-emerald-700 hover:bg-emerald-800 p-2 text-white disabled:opacity-45 transition-colors shrink-0"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </form>
            </aside>
          </div>
        </div>
      )}
    </div>
  );
};
