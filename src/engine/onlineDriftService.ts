import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  DriftCarClassId,
  DriftLiveryId,
  DriftPeerPacket,
  DriftTrackId,
  OnlineDriftRoom,
} from '../types/drift';
import { sanitizeNickname, sanitizeRoomCode } from './onlineChessService';

const DRIFT_ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateDriftRoomCode(length = 6): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += DRIFT_ROOM_ALPHABET[Math.floor(Math.random() * DRIFT_ROOM_ALPHABET.length)];
  }
  return code;
}

export function buildDriftInviteUrl(roomId: string): string {
  if (typeof window === 'undefined') return `?driftRoom=${roomId}`;
  const url = new URL(window.location.href);
  url.search = `?driftRoom=${encodeURIComponent(roomId)}`;
  return url.toString();
}

function toTimestampMs(val: unknown): number {
  if (
    val &&
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function docToOnlineDriftRoom(data: Record<string, unknown>): OnlineDriftRoom {
  return {
    id: String(data.id ?? ''),
    status: (data.status as OnlineDriftRoom['status']) ?? 'open',
    visibility: (data.visibility as OnlineDriftRoom['visibility']) ?? 'link',
    trackId: (data.trackId as DriftTrackId) ?? 'coastal-twilight',
    laps: Number(data.laps ?? 2),
    hostUid: String(data.hostUid ?? ''),
    hostName: String(data.hostName ?? 'Host'),
    hostLiveryId: (data.hostLiveryId as DriftLiveryId) ?? 'emerald-gt',
    hostCarClass: (data.hostCarClass as DriftCarClassId) ?? 'gt3',
    guestUid: String(data.guestUid ?? ''),
    guestName: String(data.guestName ?? ''),
    guestLiveryId: (data.guestLiveryId as DriftLiveryId | '') ?? '',
    guestCarClass: (data.guestCarClass as DriftCarClassId | '') ?? '',
    webrtcOffer: String(data.webrtcOffer ?? ''),
    webrtcAnswer: String(data.webrtcAnswer ?? ''),
    hostCandidates: Array.isArray(data.hostCandidates) ? data.hostCandidates.map(String) : [],
    guestCandidates: Array.isArray(data.guestCandidates) ? data.guestCandidates.map(String) : [],
    hostTelemetry: String(data.hostTelemetry ?? ''),
    guestTelemetry: String(data.guestTelemetry ?? ''),
    winnerUid: String(data.winnerUid ?? ''),
    winnerName: String(data.winnerName ?? ''),
    endReason: String(data.endReason ?? ''),
    createdAtMs: toTimestampMs(data.createdAt),
    updatedAtMs: toTimestampMs(data.updatedAt),
  };
}

export function encodeDriftPeerPacket(p: DriftPeerPacket): string {
  return [
    p.x.toFixed(2),
    p.y.toFixed(2),
    p.z.toFixed(2),
    p.yaw.toFixed(3),
    p.pitch.toFixed(3),
    p.roll.toFixed(3),
    p.speed.toFixed(1),
    p.steerAngle.toFixed(2),
    p.wheelRoll.toFixed(2),
    p.isDrifting ? 1 : 0,
    p.isBraking ? 1 : 0,
    p.drsActive ? 1 : 0,
    p.usingNitro ? 1 : 0,
    p.t.toFixed(4),
    p.lap,
    p.finished ? 1 : 0,
    p.totalRaceMs,
    p.bestLapMs,
    p.driftScore,
    p.timestamp,
  ].join('|');
}

export function decodeDriftPeerPacket(str: string): DriftPeerPacket | null {
  if (!str) return null;
  const parts = str.split('|');
  if (parts.length < 16) return null;
  return {
    x: Number(parts[0]) || 0,
    y: Number(parts[1]) || 0,
    z: Number(parts[2]) || 0,
    yaw: Number(parts[3]) || 0,
    pitch: Number(parts[4]) || 0,
    roll: Number(parts[5]) || 0,
    speed: Number(parts[6]) || 0,
    steerAngle: Number(parts[7]) || 0,
    wheelRoll: Number(parts[8]) || 0,
    isDrifting: parts[9] === '1',
    isBraking: parts[10] === '1',
    drsActive: parts[11] === '1',
    usingNitro: parts[12] === '1',
    t: Number(parts[13]) || 0,
    lap: Number(parts[14]) || 1,
    finished: parts[15] === '1',
    totalRaceMs: Number(parts[16]) || 0,
    bestLapMs: Number(parts[17]) || 0,
    driftScore: Number(parts[18]) || 0,
    timestamp: Number(parts[19]) || Date.now(),
  };
}

export async function createDriftRoom(params: {
  user: User;
  nickname: string;
  trackId: DriftTrackId;
  laps: number;
  liveryId: DriftLiveryId;
  carClass: DriftCarClassId;
  visibility: 'public' | 'link';
}): Promise<OnlineDriftRoom> {
  const roomId = generateDriftRoomCode(6);
  const hostName = sanitizeNickname(params.nickname, params.user.displayName || 'Driver').slice(0, 40);

  const payload = {
    id: roomId,
    status: 'open' as const,
    visibility: params.visibility,
    trackId: params.trackId,
    laps: Math.max(1, Math.min(10, Math.floor(params.laps))),
    hostUid: params.user.uid,
    hostName,
    hostLiveryId: params.liveryId,
    hostCarClass: params.carClass,
    guestUid: '',
    guestName: '',
    guestLiveryId: '',
    guestCarClass: '',
    webrtcOffer: '',
    webrtcAnswer: '',
    hostCandidates: [] as string[],
    guestCandidates: [] as string[],
    hostTelemetry: '',
    guestTelemetry: '',
    winnerUid: '',
    winnerName: '',
    endReason: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const path = `driftRooms/${roomId}`;
  try {
    await setDoc(doc(db, 'driftRooms', roomId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  return docToOnlineDriftRoom({
    ...payload,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });
}

export async function fetchDriftRoomById(rawCode: string): Promise<OnlineDriftRoom | null> {
  const roomId = sanitizeRoomCode(rawCode);
  if (roomId.length < 4) return null;
  const path = `driftRooms/${roomId}`;
  try {
    const snap = await getDoc(doc(db, 'driftRooms', roomId));
    if (!snap.exists()) return null;
    return docToOnlineDriftRoom(snap.data() as Record<string, unknown>);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
    return null;
  }
}

export async function joinDriftRoom(params: {
  roomId: string;
  user: User;
  nickname: string;
  liveryId: DriftLiveryId;
  carClass: DriftCarClassId;
  webrtcAnswer?: string;
  guestCandidates?: string[];
}): Promise<OnlineDriftRoom> {
  const roomId = sanitizeRoomCode(params.roomId);
  if (roomId.length < 4) {
    throw new Error('Enter a valid Racing room code.');
  }
  const path = `driftRooms/${roomId}`;
  const roomRef = doc(db, 'driftRooms', roomId);
  const guestName = sanitizeNickname(params.nickname, params.user.displayName || 'Rival').slice(0, 40);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) {
        throw new Error('Racing room not found or expired.');
      }
      const existingRoom = docToOnlineDriftRoom(snap.data() as Record<string, unknown>);
      if (existingRoom.hostUid === params.user.uid || existingRoom.guestUid === params.user.uid) {
        return existingRoom;
      }
      if (existingRoom.status !== 'open' || existingRoom.guestUid !== '') {
        throw new Error('This racing room already has two drivers.');
      }

      const updatePayload: Record<string, unknown> = {
        guestUid: params.user.uid,
        guestName,
        guestLiveryId: params.liveryId,
        guestCarClass: params.carClass,
        status: 'active',
        webrtcAnswer: params.webrtcAnswer ?? '',
        guestCandidates: (params.guestCandidates ?? []).slice(0, 30),
        updatedAt: serverTimestamp(),
      };
      tx.update(roomRef, updatePayload);

      return {
        ...existingRoom,
        guestUid: params.user.uid,
        guestName,
        guestLiveryId: params.liveryId,
        guestCarClass: params.carClass,
        status: 'active',
        webrtcAnswer: params.webrtcAnswer ?? '',
        guestCandidates: (params.guestCandidates ?? []).slice(0, 30),
      };
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('Racing room not found') || err.message.includes('already has two drivers'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeDriftRoom(
  rawCode: string,
  onUpdate: (room: OnlineDriftRoom) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const roomId = sanitizeRoomCode(rawCode);
  const ref = doc(db, 'driftRooms', roomId);

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      onUpdate(docToOnlineDriftRoom(snap.data() as Record<string, unknown>));
    },
    (err) => {
      console.warn(`Online drift room listener notice (${roomId}):`, err.message);
      onError?.(err);
    }
  );
}

export function subscribePublicDriftRooms(
  onUpdate: (rooms: OnlineDriftRoom[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'driftRooms'),
    where('visibility', '==', 'public'),
    where('status', '==', 'open'),
    limit(15)
  );

  return onSnapshot(
    q,
    (snap) => {
      const rooms: OnlineDriftRoom[] = [];
      snap.forEach((docSnap) => {
        rooms.push(docToOnlineDriftRoom(docSnap.data() as Record<string, unknown>));
      });
      onUpdate(rooms);
    },
    (err) => {
      console.warn('Open drift lobby listener notice:', err.message);
      onError?.(err);
    }
  );
}

export async function updateDriftRoomSignaling(params: {
  roomId: string;
  isHost: boolean;
  offer?: string;
  answer?: string;
  candidates?: string[];
}): Promise<void> {
  const roomId = sanitizeRoomCode(params.roomId);
  const uid = auth.currentUser?.uid;
  if (roomId.length < 4 || !uid) return;
  const roomRef = doc(db, 'driftRooms', roomId);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const fresh = docToOnlineDriftRoom(snap.data() as Record<string, unknown>);
      if (fresh.status !== 'active') return;
      if (params.isHost && fresh.hostUid !== uid) return;
      if (!params.isHost && fresh.guestUid !== uid) return;

      const updateData: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (params.isHost) {
        if (params.offer !== undefined) updateData.webrtcOffer = params.offer.slice(0, 8192);
        if (params.candidates !== undefined) updateData.hostCandidates = params.candidates.slice(0, 30);
      } else {
        if (params.answer !== undefined) updateData.webrtcAnswer = params.answer.slice(0, 8192);
        if (params.candidates !== undefined) updateData.guestCandidates = params.candidates.slice(0, 30);
      }
      tx.update(roomRef, updateData);
    });
  } catch (err) {
    // Non-fatal if room closed or guest not yet joined during WebRTC ICE gathering
    console.warn(`Drift signaling sync notice (${roomId}):`, err);
  }
}

export async function syncDriftTelemetryFallback(
  roomId: string,
  isHost: boolean,
  packetStr: string
): Promise<void> {
  const cleanId = sanitizeRoomCode(roomId);
  const uid = auth.currentUser?.uid;
  if (cleanId.length < 4 || !uid) return;
  const roomRef = doc(db, 'driftRooms', cleanId);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const fresh = docToOnlineDriftRoom(snap.data() as Record<string, unknown>);
      if (fresh.status !== 'active') return;
      if (isHost && fresh.hostUid !== uid) return;
      if (!isHost && fresh.guestUid !== uid) return;

      tx.update(roomRef, {
        ...(isHost
          ? { hostTelemetry: packetStr.slice(0, 256) }
          : { guestTelemetry: packetStr.slice(0, 256) }),
        updatedAt: serverTimestamp(),
      });
    });
  } catch {
    // Non-critical fallback packet throttle
  }
}

export async function finishDriftRace(params: {
  roomId: string;
  winnerUid: string;
  winnerName: string;
  endReason: string;
}): Promise<void> {
  const roomId = sanitizeRoomCode(params.roomId);
  const uid = auth.currentUser?.uid;
  if (roomId.length < 4 || !uid) return;
  const roomRef = doc(db, 'driftRooms', roomId);
  const path = `driftRooms/${roomId}`;

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const fresh = docToOnlineDriftRoom(snap.data() as Record<string, unknown>);
      if (fresh.status !== 'active') return;
      if (uid !== fresh.hostUid && uid !== fresh.guestUid) return;

      tx.update(roomRef, {
        status: 'finished',
        winnerUid: params.winnerUid.slice(0, 128),
        winnerName: params.winnerName.slice(0, 40),
        endReason: params.endReason.slice(0, 140),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function cancelDriftRoom(roomId: string): Promise<void> {
  const cleanId = sanitizeRoomCode(roomId);
  const uid = auth.currentUser?.uid;
  if (cleanId.length < 4 || !uid) return;
  const roomRef = doc(db, 'driftRooms', cleanId);
  const path = `driftRooms/${cleanId}`;
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const fresh = docToOnlineDriftRoom(snap.data() as Record<string, unknown>);
      if (fresh.status !== 'open' || fresh.hostUid !== uid) return;
      tx.delete(roomRef);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export type WebRtcConnectionState = 'new' | 'connecting' | 'connected' | 'disconnected' | 'failed' | 'fallback';

export interface WebRtcPeerCallbacks {
  onStateChange: (state: WebRtcConnectionState, pingMs: number) => void;
  onRemotePacket: (packet: DriftPeerPacket) => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

export class DriftPeerSession {
  private pc: RTCPeerConnection | null = null;
  private channel: RTCDataChannel | null = null;
  private state: WebRtcConnectionState = 'new';
  private pingMs = 0;
  private pingTimer: number | null = null;
  private localCandidates: string[] = [];
  private seenCandidates = new Set<string>();
  private readonly isHost: boolean;
  private readonly roomId: string;
  private readonly callbacks: WebRtcPeerCallbacks;
  private fallbackLastSentMs = 0;

  constructor(roomId: string, isHost: boolean, callbacks: WebRtcPeerCallbacks) {
    this.roomId = sanitizeRoomCode(roomId);
    this.isHost = isHost;
    this.callbacks = callbacks;
  }

  public async initialize(): Promise<void> {
    try {
      this.pc = new RTCPeerConnection(RTC_CONFIG);

      this.pc.onicecandidate = (event) => {
        if (event.candidate) {
          const candStr = JSON.stringify(event.candidate.toJSON());
          if (!this.localCandidates.includes(candStr)) {
            this.localCandidates.push(candStr);
            this.flushLocalCandidates();
          }
        }
      };

      this.pc.onconnectionstatechange = () => {
        if (!this.pc) return;
        const s = this.pc.connectionState;
        if (s === 'connected') {
          this.setState('connected');
        } else if (s === 'connecting') {
          this.setState('connecting');
        } else if (s === 'disconnected') {
          this.setState('disconnected');
        } else if (s === 'failed') {
          this.setState('fallback');
        }
      };

      if (this.isHost) {
        this.channel = this.pc.createDataChannel('driftTelemetry', {
          ordered: false,
          maxRetransmits: 0,
        });
        this.setupDataChannel(this.channel);

        const offer = await this.pc.createOffer();
        await this.pc.setLocalDescription(offer);

        await updateDriftRoomSignaling({
          roomId: this.roomId,
          isHost: true,
          offer: JSON.stringify(offer),
          candidates: this.localCandidates,
        });
      } else {
        this.pc.ondatachannel = (ev) => {
          this.channel = ev.channel;
          this.setupDataChannel(ev.channel);
        };
      }
    } catch {
      this.setState('fallback');
    }
  }

  public async handleGuestAnswer(answerJson: string): Promise<void> {
    if (!this.pc || !this.isHost || !answerJson) return;
    try {
      if (this.pc.currentRemoteDescription) return;
      const parsed = JSON.parse(answerJson) as RTCSessionDescriptionInit;
      await this.pc.setRemoteDescription(new RTCSessionDescription(parsed));
    } catch {
      // Fallback handles errors
    }
  }

  public async handleHostOffer(offerJson: string): Promise<string | null> {
    if (!this.pc || this.isHost || !offerJson) return null;
    try {
      if (this.pc.currentRemoteDescription) return null;
      const parsed = JSON.parse(offerJson) as RTCSessionDescriptionInit;
      await this.pc.setRemoteDescription(new RTCSessionDescription(parsed));
      const answer = await this.pc.createAnswer();
      await this.pc.setLocalDescription(answer);
      return JSON.stringify(answer);
    } catch {
      this.setState('fallback');
      return null;
    }
  }

  public async addRemoteCandidates(candidateStrs: string[]): Promise<void> {
    if (!this.pc) return;
    for (const candStr of candidateStrs) {
      if (!candStr || this.seenCandidates.has(candStr)) continue;
      this.seenCandidates.add(candStr);
      try {
        const json = JSON.parse(candStr);
        await this.pc.addIceCandidate(new RTCIceCandidate(json));
      } catch {
        // Continue parsing candidates
      }
    }
  }

  public sendTelemetry(packet: DriftPeerPacket): void {
    const encoded = encodeDriftPeerPacket(packet);

    if (this.channel && this.channel.readyState === 'open') {
      try {
        this.channel.send(`T:${encoded}`);
        return;
      } catch {
        // Channel failed, fall back
      }
    }

    // Fallback: throttle updates to Firestore at 4Hz (every 250ms)
    const now = Date.now();
    if (now - this.fallbackLastSentMs > 250) {
      this.fallbackLastSentMs = now;
      syncDriftTelemetryFallback(this.roomId, this.isHost, encoded).catch(() => {});
    }
  }

  public receiveFallbackTelemetry(encoded: string): void {
    if (!encoded) return;
    const pkt = decodeDriftPeerPacket(encoded);
    if (pkt) {
      this.callbacks.onRemotePacket(pkt);
    }
  }

  private setupDataChannel(dc: RTCDataChannel): void {
    dc.onopen = () => {
      this.setState('connected');
      this.startPingLoop();
    };

    dc.onclose = () => {
      this.setState('disconnected');
      this.stopPingLoop();
    };

    dc.onerror = () => {
      this.setState('fallback');
    };

    dc.onmessage = (event) => {
      if (typeof event.data !== 'string') return;
      const data = event.data;

      if (data.startsWith('T:')) {
        const decoded = decodeDriftPeerPacket(data.slice(2));
        if (decoded) {
          this.callbacks.onRemotePacket(decoded);
        }
      } else if (data.startsWith('PING:')) {
        const t = data.slice(5);
        if (this.channel && this.channel.readyState === 'open') {
          try {
            this.channel.send(`PONG:${t}`);
          } catch {
            // Ignore
          }
        }
      } else if (data.startsWith('PONG:')) {
        const sentTime = Number(data.slice(5));
        if (sentTime > 0) {
          const rtt = Math.max(1, Math.min(999, Date.now() - sentTime));
          this.pingMs = this.pingMs === 0 ? rtt : Math.round(this.pingMs * 0.7 + rtt * 0.3);
          this.callbacks.onStateChange(this.state, this.pingMs);
        }
      }
    };
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.pingTimer = window.setInterval(() => {
      if (this.channel && this.channel.readyState === 'open') {
        try {
          this.channel.send(`PING:${Date.now()}`);
        } catch {
          // Ignore
        }
      }
    }, 1200);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private flushLocalCandidates(): void {
    if (this.localCandidates.length === 0) return;
    updateDriftRoomSignaling({
      roomId: this.roomId,
      isHost: this.isHost,
      candidates: this.localCandidates,
    }).catch(() => {});
  }

  private setState(state: WebRtcConnectionState): void {
    this.state = state;
    this.callbacks.onStateChange(this.state, this.pingMs);
  }

  public destroy(): void {
    this.stopPingLoop();
    if (this.channel) {
      try {
        this.channel.close();
      } catch {
        // Ignore
      }
      this.channel = null;
    }
    if (this.pc) {
      try {
        this.pc.close();
      } catch {
        // Ignore
      }
      this.pc = null;
    }
  }
}
