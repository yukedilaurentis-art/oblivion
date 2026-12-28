import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  EmailAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  linkWithPopup,
  linkWithCredential,
  reauthenticateWithCredential,
  updatePassword,
  updateProfile,
  deleteUser,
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

const SYNTHETIC_EMAIL_DOMAIN = 'users.oblivion.app';
const SYNTHETIC_EMAIL_REGEX = /^u_[a-f0-9]{16,32}@users\.oblivion\.app$/;
const GENERIC_LOGIN_ERROR = 'Nome de usuário ou senha incorretos.';
const USERNAME_TAKEN_ERROR = 'Este nome de usuário já está sendo usado. Escolha outro.';

let pendingAuthSetup: Promise<void> | null = null;

function generateSyntheticAuthEmail(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `u_${hex}@${SYNTHETIC_EMAIL_DOMAIN}`;
}

export function isSyntheticAuthEmail(val: unknown): val is string {
  return typeof val === 'string' && SYNTHETIC_EMAIL_REGEX.test(val);
}

export function hasPasswordProvider(user: User | null): boolean {
  if (!user) return false;
  return user.providerData.some((p) => p.providerId === 'password');
}

export function hasGoogleProvider(user: User | null): boolean {
  if (!user) return false;
  return user.providerData.some((p) => p.providerId === 'google.com');
}

function getAuthErrorCode(err: unknown): string {
  return typeof err === 'object' && err !== null && 'code' in err
    ? String((err as { code?: unknown }).code || '')
    : '';
}

function mapProviderUnavailableError(code: string): string | null {
  if (code === 'auth/operation-not-allowed') {
    return 'O login por nome de usuário e senha precisa estar ativado no painel do Firebase.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Sem conexão com a internet. Tente novamente.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Muitas tentativas. Aguarde alguns instantes e tente novamente.';
  }
  return null;
}

export function mapGoogleAuthError(err: unknown): string | null {
  const code = getAuthErrorCode(err);
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return null;
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'este domínio';
    return `Domínio não autorizado no Firebase (${host}). Adicione-o em Authentication → Settings → Domínios autorizados.`;
  }
  if (code === 'auth/popup-blocked') {
    return 'O navegador bloqueou a janela de login do Google. Permita pop-ups e tente novamente.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'O login com Google precisa estar ativado no painel do Firebase.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'Esta conta Google já está associada a outro método de login.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Sem conexão com a internet. Tente novamente.';
  }
  return 'Não foi possível entrar com Google.';
}

function isTopLevelWindow(): boolean {
  try {
    return typeof window !== 'undefined' && window.self === window.top;
  } catch {
    return false;
  }
}

export async function consumeGoogleRedirectResult(): Promise<void> {
  try {
    await getRedirectResult(auth);
  } catch (err) {
    const msg = mapGoogleAuthError(err);
    if (msg) throw new Error(msg);
  }
}

export async function signInWithGoogle(): Promise<User | null> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const result = await signInWithPopup(auth, provider);
    return result.user;
  } catch (err) {
    const code = getAuthErrorCode(err);
    // Fallback to redirect only on top-level hosts (e.g. GitHub Pages / mobile browsers)
    if (
      isTopLevelWindow() &&
      (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment')
    ) {
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw err;
  }
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

/**
 * Registers a new user with displayName, unique @username, and password (NO email asked from user).
 * Passwords are handled exclusively by Firebase Authentication via a random synthetic internal alias.
 */
export async function signUpWithUsername(
  rawDisplayName: string,
  rawUsername: string,
  password: string
): Promise<UserProfile> {
  const displayName = rawDisplayName.trim().slice(0, 40);
  const normalized = sanitizeUsername(rawUsername);

  if (!displayName) {
    throw new Error('Digite seu nome.');
  }
  if (normalized.length < 3) {
    throw new Error('O nome de usuário deve ter pelo menos 3 caracteres (letras, números ou _).');
  }
  if (password.length < 6) {
    throw new Error('A senha deve ter pelo menos 6 caracteres.');
  }

  // Pre-check username availability before creating any Firebase Auth user
  try {
    const existingClaim = await getDoc(doc(db, 'usernames', normalized));
    if (existingClaim.exists()) {
      throw new Error(USERNAME_TAKEN_ERROR);
    }
  } catch (err) {
    if (err instanceof Error && err.message === USERNAME_TAKEN_ERROR) {
      throw err;
    }
    const code = getAuthErrorCode(err);
    if (code === 'permission-denied') {
      throw new Error('Não foi possível verificar o nome de usuário. Atualize as regras do Firestore.');
    }
    throw new Error('Não foi possível verificar o nome de usuário. Tente novamente.');
  }

  const syntheticEmail = generateSyntheticAuthEmail();
  let resolveSetup!: () => void;
  pendingAuthSetup = new Promise<void>((res) => {
    resolveSetup = res;
  });

  let createdUser: User | null = null;
  try {
    const cred = await createUserWithEmailAndPassword(auth, syntheticEmail, password);
    createdUser = cred.user;
    const uid = cred.user.uid;
    const memberSince = new Date().getFullYear();

    await runTransaction(db, async (tx) => {
      const claimRef = doc(db, 'usernames', normalized);
      const userRef = doc(db, 'users', uid);
      const claimSnap = await tx.get(claimRef);
      if (claimSnap.exists()) {
        throw new Error('USERNAME_TAKEN');
      }
      tx.set(claimRef, {
        uid,
        authEmail: syntheticEmail,
        createdAt: serverTimestamp(),
      });
      tx.set(userRef, {
        uid,
        displayName,
        username: normalized,
        bio: '',
        photoURL: '',
        bannerURL: '',
        avatarPosition: { ...DEFAULT_IMAGE_POSITION },
        bannerPosition: { ...DEFAULT_IMAGE_POSITION },
        memberSince,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    // Best-effort Auth display name update
    updateProfile(cred.user, { displayName }).catch(() => {});

    return {
      uid,
      displayName,
      username: normalized,
      bio: '',
      photoURL: '',
      bannerURL: '',
      avatarPosition: { ...DEFAULT_IMAGE_POSITION },
      bannerPosition: { ...DEFAULT_IMAGE_POSITION },
      memberSince,
    };
  } catch (err) {
    // Clean up orphaned Auth user if Firestore username transaction failed (e.g. race condition)
    if (createdUser) {
      await deleteUser(createdUser).catch(() => signOut(auth).catch(() => {}));
    }

    if (err instanceof Error && (err.message === 'USERNAME_TAKEN' || err.message === USERNAME_TAKEN_ERROR)) {
      throw new Error(USERNAME_TAKEN_ERROR);
    }
    const code = getAuthErrorCode(err);
    const mapped = mapProviderUnavailableError(code);
    if (mapped) throw new Error(mapped);
    if (code === 'auth/weak-password') {
      throw new Error('Escolha uma senha mais forte (mínimo de 6 caracteres).');
    }
    if (code === 'auth/email-already-in-use') {
      throw new Error('Não foi possível criar a conta. Tente novamente.');
    }
    throw new Error('Não foi possível criar a conta. Tente novamente.');
  } finally {
    resolveSetup();
    pendingAuthSetup = null;
  }
}

/**
 * Signs in with @username and password.
 * Always returns a generic error on missing user or wrong password to prevent account enumeration.
 */
export async function signInWithUsername(rawUsername: string, password: string): Promise<User> {
  const normalized = sanitizeUsername(rawUsername);
  if (normalized.length < 3 || !password) {
    throw new Error(GENERIC_LOGIN_ERROR);
  }

  let authEmail = '';
  try {
    const snap = await getDoc(doc(db, 'usernames', normalized));
    if (!snap.exists()) {
      throw new Error(GENERIC_LOGIN_ERROR);
    }
    const rawEmail = snap.data()?.authEmail;
    if (!isSyntheticAuthEmail(rawEmail)) {
      throw new Error(GENERIC_LOGIN_ERROR);
    }
    authEmail = rawEmail;
  } catch (err) {
    if (err instanceof Error && err.message === GENERIC_LOGIN_ERROR) {
      throw err;
    }
    throw new Error(GENERIC_LOGIN_ERROR);
  }

  try {
    const cred = await signInWithEmailAndPassword(auth, authEmail, password);
    return cred.user;
  } catch (err) {
    const code = getAuthErrorCode(err);
    const mapped = mapProviderUnavailableError(code);
    if (mapped) throw new Error(mapped);
    throw new Error(GENERIC_LOGIN_ERROR);
  }
}

/**
 * Completes first-time Google Sign-In setup by atomically reserving a unique @username.
 * Never overwrites an existing username claim or duplicates accounts.
 */
export async function completeGoogleUsernameSetup(
  uid: string,
  rawDisplayName: string,
  rawUsername: string
): Promise<UserProfile> {
  const normalized = sanitizeUsername(rawUsername);
  if (normalized.length < 3) {
    throw new Error('O nome de usuário deve ter pelo menos 3 caracteres (letras, números ou _).');
  }
  const displayName = rawDisplayName.trim().slice(0, 40);
  const userPath = `users/${uid}`;

  try {
    return await runTransaction(db, async (tx) => {
      const userRef = doc(db, 'users', uid);
      const claimRef = doc(db, 'usernames', normalized);
      const [userSnap, claimSnap] = await Promise.all([tx.get(userRef), tx.get(claimRef)]);

      if (claimSnap.exists() && claimSnap.data()?.uid !== uid) {
        throw new Error('USERNAME_TAKEN');
      }

      const prevData = userSnap.exists() ? userSnap.data() : null;
      const prevUsername = typeof prevData?.username === 'string' ? prevData.username : '';
      let prevAuthEmail = '';
      if (prevUsername && prevUsername !== normalized) {
        const prevClaimSnap = await tx.get(doc(db, 'usernames', prevUsername));
        const rawEmail = prevClaimSnap.exists() ? prevClaimSnap.data()?.authEmail : '';
        if (isSyntheticAuthEmail(rawEmail)) prevAuthEmail = rawEmail;
      }

      const memberSince =
        typeof prevData?.memberSince === 'number' && prevData.memberSince >= 2020
          ? prevData.memberSince
          : new Date().getFullYear();

      const photoURL = prevData ? sanitizeImageUrl(prevData.photoURL, 350000) : '';
      const bannerURL = prevData ? sanitizeImageUrl(prevData.bannerURL, 450000) : '';
      const bio = typeof prevData?.bio === 'string' ? prevData.bio : '';
      const avatarPosition = normalizeImagePos(prevData?.avatarPosition);
      const bannerPosition = normalizeImagePos(prevData?.bannerPosition);

      if (prevUsername && prevUsername !== normalized) {
        tx.delete(doc(db, 'usernames', prevUsername));
      }

      if (!claimSnap.exists()) {
        const claimPayload: Record<string, unknown> = {
          uid,
          createdAt: serverTimestamp(),
        };
        if (prevAuthEmail) {
          claimPayload.authEmail = prevAuthEmail;
        }
        tx.set(claimRef, claimPayload);
      }

      if (userSnap.exists()) {
        tx.update(userRef, {
          displayName: displayName || prevData?.displayName || '',
          username: normalized,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(userRef, {
          uid,
          displayName,
          username: normalized,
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
        displayName: displayName || prevData?.displayName || '',
        username: normalized,
        bio,
        photoURL,
        bannerURL,
        avatarPosition,
        bannerPosition,
        memberSince,
      } satisfies UserProfile;
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'USERNAME_TAKEN') {
      throw new Error(USERNAME_TAKEN_ERROR);
    }
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}

/**
 * Links a password login credential to an existing Google-only account using a synthetic internal email,
 * keeping the exact same UID, @username, playlists, and profile without exposing any real Gmail.
 */
export async function createPasswordForCurrentAccount(
  username: string,
  newPassword: string
): Promise<User> {
  const user = auth.currentUser;
  if (!user) throw new Error('Você precisa estar conectado.');
  if (hasPasswordProvider(user)) {
    throw new Error('Esta conta já possui uma senha configurada.');
  }
  const normalized = sanitizeUsername(username);
  if (normalized.length < 3) {
    throw new Error('Defina seu @usuário em Dados pessoais antes de criar uma senha.');
  }
  if (newPassword.length < 6) {
    throw new Error('A senha deve ter pelo menos 6 caracteres.');
  }

  const syntheticEmail = generateSyntheticAuthEmail();
  const credential = EmailAuthProvider.credential(syntheticEmail, newPassword);

  try {
    const result = await linkWithCredential(user, credential);
    // Persist synthetic authEmail on the existing username claim so future @username + password logins work
    await runTransaction(db, async (tx) => {
      const claimRef = doc(db, 'usernames', normalized);
      const claimSnap = await tx.get(claimRef);
      if (!claimSnap.exists() || claimSnap.data()?.uid !== user.uid) {
        throw new Error('CLAIM_NOT_FOUND');
      }
      tx.update(claimRef, { authEmail: syntheticEmail });
    });
    await result.user.reload().catch(() => {});
    return auth.currentUser || result.user;
  } catch (err) {
    const code = getAuthErrorCode(err);
    const mapped = mapProviderUnavailableError(code);
    if (mapped) throw new Error(mapped);
    if (code === 'auth/provider-already-linked') {
      throw new Error('Esta conta já possui uma senha configurada.');
    }
    if (code === 'auth/weak-password') {
      throw new Error('Escolha uma senha mais forte (mínimo de 6 caracteres).');
    }
    if (code === 'auth/requires-recent-login') {
      throw new Error('Por segurança, saia e entre novamente com o Google antes de criar a senha.');
    }
    if (err instanceof Error && err.message === 'CLAIM_NOT_FOUND') {
      throw new Error('Não foi possível vincular a senha ao seu @usuário. Tente novamente.');
    }
    throw new Error('Não foi possível criar a senha. Tente novamente.');
  }
}

/**
 * Changes password for an account that already has the password provider enabled.
 */
export async function changePasswordForCurrentAccount(
  username: string,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Você precisa estar conectado.');
  if (!currentPassword) throw new Error('Digite sua senha atual.');
  if (newPassword.length < 6) {
    throw new Error('A nova senha deve ter pelo menos 6 caracteres.');
  }

  let emailForAuth =
    user.providerData.find((p) => p.providerId === 'password')?.email || '';

  if (!emailForAuth) {
    const normalized = sanitizeUsername(username);
    if (normalized.length >= 3) {
      const snap = await getDoc(doc(db, 'usernames', normalized)).catch(() => null);
      const rawEmail = snap?.exists() ? snap.data()?.authEmail : '';
      if (isSyntheticAuthEmail(rawEmail)) emailForAuth = rawEmail;
    }
  }

  if (!emailForAuth) {
    throw new Error('Não foi possível validar sua senha atual.');
  }

  try {
    const cred = EmailAuthProvider.credential(emailForAuth, currentPassword);
    await reauthenticateWithCredential(user, cred);
    await updatePassword(user, newPassword);
  } catch (err) {
    const code = getAuthErrorCode(err);
    const mapped = mapProviderUnavailableError(code);
    if (mapped) throw new Error(mapped);
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
      throw new Error('Senha atual incorreta.');
    }
    if (code === 'auth/weak-password') {
      throw new Error('Escolha uma senha mais forte (mínimo de 6 caracteres).');
    }
    throw new Error('Não foi possível alterar a senha. Tente novamente.');
  }
}

/**
 * Links a Google account to the currently signed-in account, keeping exact same UID and data.
 */
export async function linkGoogleToCurrentAccount(): Promise<User> {
  const user = auth.currentUser;
  if (!user) throw new Error('Você precisa estar conectado.');
  if (hasGoogleProvider(user)) {
    throw new Error('O Google já está vinculado a esta conta.');
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    const result = await linkWithPopup(user, provider);
    await result.user.reload().catch(() => {});
    return auth.currentUser || result.user;
  } catch (err) {
    const code = getAuthErrorCode(err);
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('CANCELLED');
    }
    if (code === 'auth/credential-already-in-use') {
      throw new Error('Esta conta Google já está vinculada a outra conta.');
    }
    if (code === 'auth/provider-already-linked') {
      throw new Error('O Google já está vinculado a esta conta.');
    }
    if (code === 'auth/account-exists-with-different-credential') {
      throw new Error('Esta conta Google já está associada a outro login.');
    }
    if (code === 'auth/email-already-in-use') {
      throw new Error('Esta conta Google já está vinculada a outra conta.');
    }
    if (code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'este domínio';
      throw new Error(`Domínio não autorizado no Firebase (${host}). Adicione-o em Authentication → Settings → Domínios autorizados.`);
    }
    throw new Error('Não foi possível vincular a conta Google. Tente novamente.');
  }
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
  if (pendingAuthSetup) {
    await pendingAuthSetup;
  }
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
      let prevAuthEmail = '';
      if (prevUsername && prevUsername !== normalizedUsername) {
        const prevClaimSnap = await tx.get(doc(db, 'usernames', prevUsername));
        const rawEmail = prevClaimSnap.exists() ? prevClaimSnap.data()?.authEmail : '';
        if (isSyntheticAuthEmail(rawEmail)) {
          prevAuthEmail = rawEmail;
        }
      }
      if (!prevAuthEmail) {
        const providerEmail =
          auth.currentUser?.uid === uid
            ? auth.currentUser.providerData.find((p) => p.providerId === 'password')?.email
            : '';
        if (isSyntheticAuthEmail(providerEmail)) {
          prevAuthEmail = providerEmail;
        }
      }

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
        const claimPayload: Record<string, unknown> = {
          uid,
          createdAt: serverTimestamp(),
        };
        if (prevAuthEmail) {
          claimPayload.authEmail = prevAuthEmail;
        }
        tx.set(doc(db, 'usernames', normalizedUsername), claimPayload);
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
      throw new Error(USERNAME_TAKEN_ERROR);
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
