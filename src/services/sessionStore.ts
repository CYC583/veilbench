import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import type { SanitizedFirestoreSession } from '../types/audit';
import { ensureAnonymousUser, getFirebaseServices } from '../config/firebase';

const COLLECTION_NAME = 'sanitized_sessions';
const CLOUD_OPT_IN_KEY = 'veilbench.cloudHistoryOptIn';
const LOCAL_SESSIONS_KEY = 'veilbench.localSanitizedSessions.v1';

export type FirestoreSyncState = 'local_only' | 'pending' | 'synced' | 'failed';

function devDebug(scope: string, err: unknown): void {
  if (import.meta.env?.DEV) console.debug(`[veilbench:${scope}]`, err);
}

/** VB-059: Cloud Firestore session persistence is opt-in (default OFF = local-only). */
export function isCloudHistoryEnabled(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(CLOUD_OPT_IN_KEY) === 'true';
  } catch (err) {
    devDebug('sessionStore:optInRead', err);
    return false;
  }
}

export function setCloudHistoryEnabled(enabled: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CLOUD_OPT_IN_KEY, enabled ? 'true' : 'false');
    }
  } catch (err) {
    devDebug('sessionStore:optInWrite', err);
  }
}

function readLocalSessions(): SanitizedFirestoreSession[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(LOCAL_SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SanitizedFirestoreSession[]) : [];
  } catch (err) {
    devDebug('sessionStore:localRead', err);
    return [];
  }
}

function writeLocalSessions(sessions: SanitizedFirestoreSession[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LOCAL_SESSIONS_KEY, JSON.stringify(sessions.slice(0, 12)));
    }
  } catch (err) {
    devDebug('sessionStore:localWrite', err);
  }
}

/**
 * Persists strictly Zero-PII sanitized audit sessions.
 * VB-059: By default, sessions are saved locally only (zero Firestore writes) unless the user
 * explicitly enables cloud history sync in the History drawer.
 */
export async function saveSanitizedSession(
  session: Omit<SanitizedFirestoreSession, 'uid'>
): Promise<{ payload: SanitizedFirestoreSession; synced: Promise<FirestoreSyncState> }> {
  const cloudOptIn = isCloudHistoryEnabled();
  const payload: SanitizedFirestoreSession = {
    ...session,
    uid: 'local-device-only',
    updatedAt: new Date().toISOString(),
  };

  // Always save locally so the History drawer works offline and without cloud upload.
  const existing = readLocalSessions().filter((s) => s.id !== payload.id);
  writeLocalSessions([payload, ...existing]);

  if (!cloudOptIn) {
    return { payload, synced: Promise.resolve<FirestoreSyncState>('local_only') };
  }

  const { db } = getFirebaseServices();
  const user = await ensureAnonymousUser();
  payload.uid = user?.uid ?? 'local-offline-session';

  if (!db || !user) {
    return { payload, synced: Promise.resolve<FirestoreSyncState>('local_only') };
  }

  try {
    const ref = doc(db, COLLECTION_NAME, payload.id);
    const data = Object.fromEntries(Object.entries(payload).filter(([, v]) => v !== undefined));
    const synced = setDoc(ref, data, { merge: true }).then(
      (): FirestoreSyncState => 'synced',
      (): FirestoreSyncState => 'failed'
    );
    return { payload, synced };
  } catch (err) {
    devDebug('sessionStore:save', err);
    return { payload, synced: Promise.resolve<FirestoreSyncState>('failed') };
  }
}

export async function listSanitizedSessions(): Promise<SanitizedFirestoreSession[]> {
  const local = readLocalSessions();
  if (!isCloudHistoryEnabled()) return local;

  const { db } = getFirebaseServices();
  const user = await ensureAnonymousUser();
  if (!db || !user) {
    return local;
  }

  let remote: SanitizedFirestoreSession[] = [];
  try {
    const q = query(
      collection(db, COLLECTION_NAME),
      where('uid', '==', user.uid),
      orderBy('updatedAt', 'desc'),
      limit(12)
    );
    const snap = await getDocs(q);
    remote = snap.docs.map((d) => d.data() as SanitizedFirestoreSession);
  } catch (err) {
    devDebug('sessionStore:list', err);
    try {
      const fallbackQ = query(
        collection(db, COLLECTION_NAME),
        where('uid', '==', user.uid),
        limit(24)
      );
      const snap = await getDocs(fallbackQ);
      remote = snap.docs
        .map((d) => d.data() as SanitizedFirestoreSession)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 12);
    } catch (fallbackErr) {
      devDebug('sessionStore:listFallback', fallbackErr);
    }
  }

  const byId = new Map<string, SanitizedFirestoreSession>();
  for (const s of [...remote, ...local]) {
    const prev = byId.get(s.id);
    if (!prev || s.updatedAt > prev.updatedAt) byId.set(s.id, s);
  }
  return [...byId.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 12);
}

/**
 * Deletes one of the signed-in user's sessions locally, and from Firestore when cloud history is enabled.
 */
export async function deleteSanitizedSession(id: string): Promise<FirestoreSyncState> {
  writeLocalSessions(readLocalSessions().filter((s) => s.id !== id));
  if (!isCloudHistoryEnabled()) return 'local_only';

  const { db } = getFirebaseServices();
  const user = await ensureAnonymousUser();
  if (!db || !user) return 'local_only';
  try {
    await deleteDoc(doc(db, COLLECTION_NAME, id));
    return 'synced';
  } catch (err) {
    devDebug('sessionStore:delete', err);
    return 'failed';
  }
}

/**
 * A VeilBench Pocket (iOS) audit handed to the web. Tokens only: the vault stays on the phone.
 * The phone shares a link with a 128-bit ID in the fragment (see integrations/relayLink.ts); the ID is the
 * only way to read the relay, and firestore.rules allow a single get of an exact, unexpired ID.
 */
export interface RelayAudit {
  id: string;
  flags: Array<{ title: string; severity: 'high' | 'medium' | 'low'; summary: string }>;
  emailSanitized: string;
  expiresAt: Date | null;
}

export type RelayReadResult =
  | { status: 'ok'; audit: RelayAudit }
  | { status: 'invalid_link' | 'not_found' | 'offline' | 'error' };

export async function readRelayAudit(id: string): Promise<RelayReadResult> {
  if (!/^[0-9a-f]{32}$/.test(id)) return { status: 'invalid_link' };
  const { db } = getFirebaseServices();
  const user = await ensureAnonymousUser();
  if (!db || !user) return { status: 'offline' };
  try {
    // Always from the server: a cached copy must never outlive the relay's expiry.
    const snap = await getDocFromServer(doc(db, 'relays', id));
    if (!snap.exists()) return { status: 'not_found' };
    const d = snap.data() as Record<string, unknown>;
    const expires = d.expiresAt as { toDate?: () => Date } | undefined;
    const expiresAt = typeof expires?.toDate === 'function' ? expires.toDate() : null;
    if (expiresAt && expiresAt.getTime() <= Date.now()) return { status: 'not_found' };
    const flags = Array.isArray(d.flags) ? d.flags.filter((f): f is RelayAudit['flags'][number] =>
      !!f && typeof f === 'object' && typeof (f as { title?: unknown }).title === 'string'
      && typeof (f as { summary?: unknown }).summary === 'string'
      && ['high', 'medium', 'low'].includes((f as { severity?: string }).severity ?? '')).slice(0, 5) : [];
    return {
      status: 'ok',
      audit: { id, flags, emailSanitized: typeof d.emailSanitized === 'string' ? d.emailSanitized : '', expiresAt },
    };
  } catch (err) {
    const code = (err as { code?: string } | null)?.code;
    // Rules deny reads of expired or unknown IDs; to the user that is the same as "not found".
    if (code === 'permission-denied' || code === 'not-found') return { status: 'not_found' };
    if (code === 'unavailable') return { status: 'offline' };
    return { status: 'error' };
  }
}
