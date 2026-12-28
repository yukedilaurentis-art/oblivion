import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocs,
  getDocFromServer,
  setDoc,
  deleteDoc,
  collection,
  query,
  where,
  limit,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  HistoryItem,
  ImagePosition,
  Playlist,
  ThemeSettings,
  Channel,
  Track,
  UserProfile,
} from '../types/player';

export const DEFAULT_IMAGE_POSITION: ImagePosition = { x: 50, y: 50, zoom: 1 };

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = firebaseConfig.firestoreDatabaseId
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || 'unknown')
      : 'unknown';
  console.error('Firestore Error:', { operationType, path, code });
  if (code === 'permission-denied') {
    throw new Error('Sem permissão para concluir esta ação.');
  }
  throw new Error('Não foi possível concluir a operação. Tente novamente.');
}

function sanitizeImageUrl(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLen) return '';
  if (
    /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed) ||
    /^https:\/\//.test(trimmed)
  ) {
    return trimmed;
  }
  return '';
}

function sanitizeHttpsUrl(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLen) return '';
  return /^https:\/\//.test(trimmed) ? trimmed : '';
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function subscribeToAuth(cb: (user: User | null) => void) {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogle(): Promise<User | null> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export function sanitizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 24);
}

export function normalizeImagePos(pos?: Partial<ImagePosition>): ImagePosition {
  const x = typeof pos?.x === 'number' && Number.isFinite(pos.x) ? Math.min(100, Math.max(0, pos.x)) : 50;
  const y = typeof pos?.y === 'number' && Number.isFinite(pos.y) ? Math.min(100, Math.max(0, pos.y)) : 50;
  const zoom =
    typeof pos?.zoom === 'number' && Number.isFinite(pos.zoom) ? Math.min(3, Math.max(1, pos.zoom)) : 1;
  return { x, y, zoom };
}

export function createEmptyProfile(uid: string): UserProfile {
  return {
    uid,
    displayName: '',
    username: '',
    bio: '',
    photoURL: '',
    bannerURL: '',
    avatarPosition: { ...DEFAULT_IMAGE_POSITION },
    bannerPosition: { ...DEFAULT_IMAGE_POSITION },
    memberSince: new Date().getFullYear(),
  };
}

function mapDocToProfile(uid: string, data: Record<string, any>): UserProfile {
  return {
    uid,
    displayName: typeof data.displayName === 'string' ? data.displayName : '',
    username: typeof data.username === 'string' ? data.username : '',
    bio: typeof data.bio === 'string' ? data.bio : '',
    photoURL: sanitizeImageUrl(data.photoURL, 350000),
    bannerURL: sanitizeImageUrl(data.bannerURL, 450000),
    avatarPosition: normalizeImagePos(data.avatarPosition),
    bannerPosition: normalizeImagePos(data.bannerPosition),
    memberSince:
      typeof data.memberSince === 'number' && data.memberSince >= 2020
        ? data.memberSince
        : new Date().getFullYear(),
  };
}

/**
 * Ensures an empty profile doc exists for newly signed-in users
 * (zero default name, username, bio, photo, banner, or playlists).
 */
export async function loadOrCreateUserProfile(uid: string): Promise<UserProfile> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return mapDocToProfile(uid, snap.data());
    }
    const empty = createEmptyProfile(uid);
    await setDoc(ref, {
      ...empty,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return empty;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function checkUsernameAvailability(
  rawUsername: string,
  currentUid: string
): Promise<{ available: boolean; normalized: string; reason?: string }> {
  const normalized = sanitizeUsername(rawUsername);
  if (!normalized) return { available: true, normalized: '' };
  if (normalized.length < 3) {
    return { available: false, normalized, reason: 'Mínimo de 3 caracteres.' };
  }
  const path = `usernames/${normalized}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', normalized));
    if (!snap.exists()) return { available: true, normalized };
    if (snap.data()?.uid === currentUid) return { available: true, normalized };
    return { available: false, normalized, reason: 'Este @usuário já está em uso.' };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Saves profile changes and claims/releases @username atomically inside a Firestore transaction.
 */
export async function saveUserProfileWithUsername(
  uid: string,
  draft: {
    displayName: string;
    username: string;
    bio: string;
    photoURL: string;
    bannerURL: string;
    avatarPosition: ImagePosition;
    bannerPosition: ImagePosition;
  }
): Promise<UserProfile> {
  const normalizedUsername = sanitizeUsername(draft.username);
  if (normalizedUsername && normalizedUsername.length < 3) {
    throw new Error('O @usuário deve ter pelo menos 3 caracteres.');
  }

  const displayName = draft.displayName.trim().slice(0, 40);
  const bio = draft.bio.trim().slice(0, 240);
  const photoURL = draft.photoURL || '';
  const bannerURL = draft.bannerURL || '';

  if (photoURL.length > 350000) {
    throw new Error('A foto de perfil excede o tamanho máximo permitido.');
  }
  if (bannerURL.length > 450000) {
    throw new Error('O banner excede o tamanho máximo permitido.');
  }

  const avatarPosition = normalizeImagePos(draft.avatarPosition);
  const bannerPosition = normalizeImagePos(draft.bannerPosition);
  const userPath = `users/${uid}`;

  try {
    const saved = await runTransaction(db, async (tx) => {
      const userRef = doc(db, 'users', uid);
      const userSnap = await tx.get(userRef);
      const prevData = userSnap.exists() ? userSnap.data() : null;
      const prevUsername = typeof prevData?.username === 'string' ? prevData.username : '';
      const memberSince =
        typeof prevData?.memberSince === 'number' && prevData.memberSince >= 2020
          ? prevData.memberSince
          : new Date().getFullYear();

      // Step 1: Perform all reads before any writes
      let newClaimExists = false;
      let newClaimUid: string | null = null;
      if (normalizedUsername && normalizedUsername !== prevUsername) {
        const newClaimRef = doc(db, 'usernames', normalizedUsername);
        const newClaimSnap = await tx.get(newClaimRef);
        if (newClaimSnap.exists()) {
          newClaimExists = true;
          newClaimUid = newClaimSnap.data()?.uid || null;
        }
      }

      if (newClaimExists && newClaimUid && newClaimUid !== uid) {
        throw new Error('USERNAME_TAKEN');
      }

      // Step 2: Atomic writes
      if (prevUsername && prevUsername !== normalizedUsername) {
        tx.delete(doc(db, 'usernames', prevUsername));
      }

      if (normalizedUsername && normalizedUsername !== prevUsername) {
        tx.set(doc(db, 'usernames', normalizedUsername), {
          uid,
          createdAt: serverTimestamp(),
        });
      }

      if (userSnap.exists()) {
        tx.update(userRef, {
          displayName,
          username: normalizedUsername,
          bio,
          photoURL,
          bannerURL,
          avatarPosition,
          bannerPosition,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(userRef, {
          uid,
          displayName,
          username: normalizedUsername,
          bio,
          photoURL,
          bannerURL,
          avatarPosition,
          bannerPosition,
          memberSince,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      return {
        uid,
        displayName,
        username: normalizedUsername,
        bio,
        photoURL,
        bannerURL,
        avatarPosition,
        bannerPosition,
        memberSince,
      } satisfies UserProfile;
    });

    return saved;
  } catch (error) {
    if (error instanceof Error && error.message === 'USERNAME_TAKEN') {
      throw new Error('Este @usuário já está em uso.');
    }
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

function sanitizeDocId(rawId: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return cleaned || 'item';
}

function toSavedTrackPayload(
  uid: string,
  track: Track,
  extras?: { addedAt?: number; playedAt?: number }
) {
  const id = sanitizeDocId(track.id);
  const payload: Record<string, any> = {
    ownerUid: uid,
    id,
    title: String(track.title || '').slice(0, 300),
    artist: String(track.artist || '').slice(0, 160),
    duration: Number.isFinite(track.duration) ? Math.max(0, Math.min(864000, track.duration)) : 0,
    durationFormatted: String(track.durationFormatted || '00:00').slice(0, 24),
    thumbnail: sanitizeHttpsUrl(track.thumbnail, 600),
    category: String(track.category || 'Música').slice(0, 80),
  };
  if (typeof extras?.addedAt === 'number') payload.addedAt = extras.addedAt;
  if (typeof extras?.playedAt === 'number') payload.playedAt = extras.playedAt;
  return { id, payload };
}

function toCompactPlaylistTrack(track: Track) {
  return {
    id: sanitizeDocId(track.id),
    title: String(track.title || '').slice(0, 200),
    artist: String(track.artist || '').slice(0, 120),
    duration: Number.isFinite(track.duration) ? Math.max(0, Math.min(864000, track.duration)) : 0,
    durationFormatted: String(track.durationFormatted || '00:00').slice(0, 24),
    thumbnail: sanitizeHttpsUrl(track.thumbnail, 400),
    category: String(track.category || 'Música').slice(0, 60),
  };
}

export async function fetchUserLibraryData(uid: string): Promise<{
  favorites: Track[];
  history: HistoryItem[];
  playlists: Playlist[];
  prefs: Partial<ThemeSettings> | null;
  followedChannels: Channel[] | null;
}> {
  const favPath = `users/${uid}/favorites`;
  const histPath = `users/${uid}/history`;
  const plPath = `users/${uid}/playlists`;
  const prefsPath = `users/${uid}/settings/prefs`;

  const [favSnap, histSnap, plSnap, prefsSnap] = await Promise.all([
    getDocs(query(collection(db, favPath), where('ownerUid', '==', uid), limit(100))).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, favPath)
    ),
    getDocs(query(collection(db, histPath), where('ownerUid', '==', uid), limit(100))).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, histPath)
    ),
    getDocs(query(collection(db, plPath), where('ownerUid', '==', uid), limit(50))).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, plPath)
    ),
    getDoc(doc(db, 'users', uid, 'settings', 'prefs')).catch((err) =>
      handleFirestoreError(err, OperationType.GET, prefsPath)
    ),
  ]);

  const favMap = new Map<string, Track>();
  favSnap.forEach((d) => {
    const data = d.data();
    if (!data?.id || favMap.has(data.id)) return;
    favMap.set(data.id, {
      id: data.id,
      title: data.title || '',
      artist: data.artist || '',
      duration: data.duration || 0,
      durationFormatted: data.durationFormatted || '00:00',
      thumbnail: data.thumbnail || '',
      category: data.category || 'Favoritos',
      addedAt: data.addedAt,
    });
  });

  const histMap = new Map<string, HistoryItem>();
  histSnap.forEach((d) => {
    const data = d.data();
    if (!data?.id) return;
    const playedAt = typeof data.playedAt === 'number' ? data.playedAt : 0;
    const existing = histMap.get(data.id);
    if (!existing || playedAt > existing.playedAt) {
      histMap.set(data.id, {
        track: {
          id: data.id,
          title: data.title || '',
          artist: data.artist || '',
          duration: data.duration || 0,
          durationFormatted: data.durationFormatted || '00:00',
          thumbnail: data.thumbnail || '',
          category: data.category || 'Histórico',
        },
        playedAt,
      });
    }
  });

  const playlists: Playlist[] = [];
  plSnap.forEach((d) => {
    const data = d.data();
    if (!data?.id) return;
    playlists.push({
      id: data.id,
      title: data.title || 'Playlist',
      description: data.description || '',
      coverGradient: data.coverGradient || 'from-violet-600 to-indigo-950',
      coverImage: sanitizeImageUrl(data.coverImage, 350000),
      tracks: Array.isArray(data.tracks) ? data.tracks : [],
      createdAt: data.createdAt || Date.now(),
      updatedAt: data.updatedAt || Date.now(),
    });
  });

  const favorites = Array.from(favMap.values()).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  const history = Array.from(histMap.values()).sort((a, b) => b.playedAt - a.playedAt);
  playlists.sort((a, b) => b.updatedAt - a.updatedAt);

  const rawPrefs = prefsSnap.exists() ? prefsSnap.data() : null;
  const prefs = rawPrefs
    ? ({
        mode: rawPrefs.mode,
        accentColorId: rawPrefs.accentColorId,
        contentTopic: rawPrefs.contentTopic,
        autoPlayNext: rawPrefs.autoPlayNext,
        strictFilter: rawPrefs.strictFilter,
        defaultMode: rawPrefs.defaultMode,
        ...(rawPrefs.animationSpeed ? { animationSpeed: rawPrefs.animationSpeed } : {}),
        ...(rawPrefs.audioQuality ? { audioQuality: rawPrefs.audioQuality } : {}),
        ...(typeof rawPrefs.hapticFeedback === 'boolean' ? { hapticFeedback: rawPrefs.hapticFeedback } : {}),
        ...(typeof rawPrefs.visualizerEnabled === 'boolean' ? { visualizerEnabled: rawPrefs.visualizerEnabled } : {}),
      } as Partial<ThemeSettings>)
    : null;

  const followedChannels: Channel[] | null =
    rawPrefs && Array.isArray(rawPrefs.followedChannels)
      ? rawPrefs.followedChannels
          .filter((ch: any) => ch && typeof ch.name === 'string' && ch.name.trim())
          .map((ch: any) => ({
            id: String(ch.id || ch.name).slice(0, 120),
            name: String(ch.name).slice(0, 120),
            avatar: sanitizeHttpsUrl(ch.avatar, 400),
            subscribers: String(ch.subscribers || 'Criador do YouTube').slice(0, 80),
            followedAt: typeof ch.followedAt === 'number' ? ch.followedAt : Date.now(),
          }))
      : null;

  return { favorites, history, playlists, prefs, followedChannels };
}

export async function upsertFavoriteTrack(uid: string, track: Track) {
  const { id, payload } = toSavedTrackPayload(uid, track, { addedAt: Date.now() });
  const path = `users/${uid}/favorites/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'favorites', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteFavoriteTrack(uid: string, trackId: string) {
  const id = sanitizeDocId(trackId);
  const path = `users/${uid}/favorites/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'favorites', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertHistoryTrack(uid: string, track: Track, playedAt: number) {
  const { id, payload } = toSavedTrackPayload(uid, track, { playedAt });
  const path = `users/${uid}/history/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'history', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function clearRemoteHistory(uid: string) {
  const path = `users/${uid}/history`;
  try {
    const snap = await getDocs(query(collection(db, path), where('ownerUid', '==', uid), limit(100)));
    const batch = writeBatch(db);
    snap.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertPlaylistRemote(uid: string, playlist: Playlist) {
  const id = sanitizeDocId(playlist.id);
  const path = `users/${uid}/playlists/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'playlists', id), {
      ownerUid: uid,
      id,
      title: String(playlist.title || 'Playlist').slice(0, 100),
      description: String(playlist.description || '').slice(0, 240),
      coverGradient: String(playlist.coverGradient || 'from-violet-600 to-indigo-950').slice(0, 120),
      coverImage: sanitizeImageUrl(playlist.coverImage, 350000),
      tracks: (playlist.tracks || []).slice(0, 200).map(toCompactPlaylistTrack),
      createdAt: playlist.createdAt || Date.now(),
      updatedAt: playlist.updatedAt || Date.now(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToUserPlaylists(
  uid: string,
  onUpdate: (playlists: Playlist[]) => void
): () => void {
  const plPath = `users/${uid}/playlists`;
  const q = query(collection(db, plPath), where('ownerUid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const next: Playlist[] = [];
      snap.forEach((d) => {
        const data = d.data();
        if (!data?.id) return;
        next.push({
          id: data.id,
          title: data.title || 'Playlist',
          description: data.description || '',
          coverGradient: data.coverGradient || 'from-violet-600 to-indigo-950',
          coverImage: sanitizeImageUrl(data.coverImage, 350000),
          tracks: Array.isArray(data.tracks) ? data.tracks : [],
          createdAt: data.createdAt || Date.now(),
          updatedAt: data.updatedAt || Date.now(),
        });
      });
      next.sort((a, b) => b.updatedAt - a.updatedAt);
      onUpdate(next);
    },
    (error) => {
      console.warn('Playlist realtime sync warning:', error);
    }
  );
}

export async function deletePlaylistRemote(uid: string, playlistId: string) {
  const id = sanitizeDocId(playlistId);
  const path = `users/${uid}/playlists/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'playlists', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveUserPrefsRemote(
  uid: string,
  settings: ThemeSettings,
  followedChannels?: Channel[]
) {
  const path = `users/${uid}/settings/prefs`;
  try {
    const payload: Record<string, any> = {
      ownerUid: uid,
      mode:
        settings.mode === 'light'
          ? 'light'
          : settings.mode === 'amoled_black' || settings.mode === 'dark'
          ? 'amoled_black'
          : 'amoled',
      accentColorId: String(settings.accentColorId || 'roxo').slice(0, 32),
      contentTopic: String(settings.contentTopic || '').trim().slice(0, 80),
      autoPlayNext: Boolean(settings.autoPlayNext ?? true),
      strictFilter: Boolean(settings.strictFilter ?? false),
      defaultMode: settings.defaultMode === 'audio' ? 'audio' : 'video',
      animationSpeed:
        settings.animationSpeed === 'snappy' || settings.animationSpeed === 'reduced'
          ? settings.animationSpeed
          : 'normal',
      audioQuality:
        settings.audioQuality === 'standard' || settings.audioQuality === 'saver'
          ? settings.audioQuality
          : 'high',
      hapticFeedback: Boolean(settings.hapticFeedback ?? true),
      visualizerEnabled: Boolean(settings.visualizerEnabled ?? false),
      updatedAt: serverTimestamp(),
    };
    if (Array.isArray(followedChannels)) {
      payload.followedChannels = followedChannels.slice(0, 200).map((ch) => ({
        id: String(ch.id || ch.name).slice(0, 120),
        name: String(ch.name).slice(0, 120),
        avatar: sanitizeHttpsUrl(ch.avatar, 400),
        subscribers: String(ch.subscribers || 'Criador do YouTube').slice(0, 80),
        followedAt: typeof ch.followedAt === 'number' ? ch.followedAt : Date.now(),
      }));
    }
    await setDoc(doc(db, 'users', uid, 'settings', 'prefs'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
