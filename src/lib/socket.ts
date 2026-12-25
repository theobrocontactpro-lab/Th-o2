import { io, type Socket } from 'socket.io-client';
import type { AckResult, AvatarFrame, PhotoFilter } from '../shared/types';

let socketInstance: Socket | null = null;

export function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io({
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
      reconnectionDelayMax: 3000,
      transports: ['websocket', 'polling'],
    });
  }
  return socketInstance;
}

export function emitAck<T = undefined>(
  event: string,
  payload?: unknown
): Promise<AckResult<T>> {
  const socket = getSocket();
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      resolve({ ok: false, error: 'Le serveur met trop de temps à répondre.' });
    }, 9000);

    const handler = (res: AckResult<T>) => {
      window.clearTimeout(timer);
      resolve(res || { ok: false, error: 'Réponse invalide.' });
    };

    if (payload === undefined) {
      socket.emit(event, handler);
    } else {
      socket.emit(event, payload, handler);
    }
  });
}

export interface StoredSession {
  roomCode: string;
  playerId: string;
  playerToken: string;
}

export interface StoredProfile {
  name: string;
  avatar: string;
  photoUrl?: string;
  avatarFrame?: AvatarFrame;
  photoFilter?: PhotoFilter;
  color: string;
}

const SESSION_KEY = 'lbaj_session_v1';
const PROFILE_KEY = 'lbaj_profile_v1';

export function saveSession(session: StoredSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(SESSION_KEY);
    } else {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (
      typeof parsed.roomCode === 'string' &&
      typeof parsed.playerId === 'string' &&
      typeof parsed.playerToken === 'string'
    ) {
      return parsed as StoredSession;
    }
  } catch {
    // Ignore
  }
  return null;
}

export function saveProfile(profile: StoredProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore
  }
}

export function loadProfile(): StoredProfile | null {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredProfile>;
    if (
      typeof parsed.name === 'string' &&
      typeof parsed.avatar === 'string' &&
      typeof parsed.color === 'string'
    ) {
      return parsed as StoredProfile;
    }
  } catch {
    // Ignore
  }
  return null;
}
