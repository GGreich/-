import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DEFAULT_FONT_COLOR_LIGHT, isForbiddenRedColor } from './colors';
import {
  computeKeyFingerprint,
  deriveSharedAesKey,
  encryptText,
  exportAesKeyBase64,
  generateGroupRoomKey,
  importAesKeyBase64,
  type StoredIdentityKeys,
} from './crypto';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  SCHEMA_LIMITS,
  type Chat,
  type ChatMember,
  type ChatMessage,
  type CreatedBot,
  type MediaMeta,
  type MessageType,
  type UserPublicProfile,
  type UserRole,
  type VideoPost,
} from '../types/messenger';

export const ADMIN_BOOTSTRAP_EMAIL = 'guli83969@gmail.com';

const AVATAR_COLORS = [
  '#7C3AED',
  '#6D28D9',
  '#8B5CF6',
  '#18181B',
  '#4F46E5',
  '#0EA5E9',
  '#10B981',
  '#3F3F46',
];

const FORBIDDEN_ADULT_PATTERNS = [
  /\b18\s*\+/i,
  /порно/i,
  /хента[йя]/i,
  /эротик/i,
  /porn/i,
  /hentai/i,
  /\bxxx\b/i,
  /\bnsfw\b/i,
  /onlyfans/i,
  /\bnude\b/i,
  /обнаж/i,
  /интим/i,
];

export function hasForbiddenAdultContent(text: string): boolean {
  return FORBIDDEN_ADULT_PATTERNS.some((re) => re.test(text));
}

export function isUserAdmin(profile: UserPublicProfile | null, email?: string | null): boolean {
  if (!profile || !email) return false;
  return email.trim().toLowerCase() === ADMIN_BOOTSTRAP_EMAIL;
}

export function pickAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function generateRandomId(prefix = 'id'): string {
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${prefix}_${hex}`.slice(0, SCHEMA_LIMITS.ID_MAX);
}

export function generateBotToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `gram_${hex}`;
}

function sanitizeUsername(raw: string, fallbackUid: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (cleaned.length >= SCHEMA_LIMITS.USERNAME_MIN) {
    return cleaned.slice(0, SCHEMA_LIMITS.USERNAME_MAX);
  }
  const suffix = fallbackUid.replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 8);
  return `user_${suffix || '01'}`.slice(0, SCHEMA_LIMITS.USERNAME_MAX);
}

export function validateUsernameInput(raw: string): {
  valid: boolean;
  clean: string;
  lower: string;
  error?: string;
} {
  const clean = raw.trim().replace(/^@+/, '');
  const lower = clean.toLowerCase();
  if (!clean) {
    return { valid: false, clean: '', lower: '', error: 'Введите @username' };
  }
  if (clean.length < SCHEMA_LIMITS.USERNAME_MIN) {
    return {
      valid: false,
      clean,
      lower,
      error: `Минимум ${SCHEMA_LIMITS.USERNAME_MIN} символа`,
    };
  }
  if (clean.length > SCHEMA_LIMITS.USERNAME_MAX) {
    return {
      valid: false,
      clean: clean.slice(0, SCHEMA_LIMITS.USERNAME_MAX),
      lower: lower.slice(0, SCHEMA_LIMITS.USERNAME_MAX),
      error: `Максимум ${SCHEMA_LIMITS.USERNAME_MAX} символа`,
    };
  }
  if (!/^[a-zA-Z0-9_]{3,32}$/.test(clean)) {
    return {
      valid: false,
      clean,
      lower,
      error: 'Только латинские буквы (a–z), цифры (0–9) и _',
    };
  }
  return { valid: true, clean, lower };
}

export async function checkUsernameAvailability(
  rawUsername: string,
  currentUid?: string,
): Promise<{
  valid: boolean;
  available: boolean;
  clean: string;
  lower: string;
  reason?: string;
}> {
  const parsed = validateUsernameInput(rawUsername);
  if (!parsed.valid) {
    return {
      valid: false,
      available: false,
      clean: parsed.clean,
      lower: parsed.lower,
      reason: parsed.error,
    };
  }

  try {
    const snap = await getDoc(doc(db, 'usernames', parsed.lower));
    if (snap.exists()) {
      const ownerUid = snap.data()?.uid as string | undefined;
      if (ownerUid && ownerUid !== currentUid) {
        return {
          valid: true,
          available: false,
          clean: parsed.clean,
          lower: parsed.lower,
          reason: 'Этот @username уже занят другим пользователем',
        };
      }
    }
    return {
      valid: true,
      available: true,
      clean: parsed.clean,
      lower: parsed.lower,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `usernames/${parsed.lower}`);
  }
}

async function syncUsernameLookup(
  uid: string,
  username: string,
  previousUsernameLower?: string,
): Promise<void> {
  const lower = username.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,32}$/.test(lower)) return;
  try {
    const lookupRef = doc(db, 'usernames', lower);
    const snap = await getDoc(lookupRef);
    if (!snap.exists() || snap.data()?.uid === uid) {
      await setDoc(lookupRef, {
        uid,
        username: username.trim().slice(0, SCHEMA_LIMITS.USERNAME_MAX),
        usernameLower: lower,
        updatedAt: serverTimestamp(),
      });
    }
    const prevLower = previousUsernameLower?.trim().toLowerCase();
    if (prevLower && prevLower !== lower && /^[a-z0-9_]{3,32}$/.test(prevLower)) {
      const prevRef = doc(db, 'usernames', prevLower);
      const prevSnap = await getDoc(prevRef);
      if (prevSnap.exists() && prevSnap.data()?.uid === uid) {
        await deleteDoc(prevRef);
      }
    }
  } catch {
    // Non-blocking username directory sync
  }
}

async function syncMemberProfileAcrossChats(
  uid: string,
  updates: { displayName?: string; username?: string },
): Promise<void> {
  try {
    const q = query(
      collection(db, 'chats'),
      where('participantIds', 'array-contains', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    await Promise.allSettled(
      snap.docs.map((chatDoc) => {
        const payload: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        if (updates.displayName) payload.displayName = updates.displayName;
        if (updates.username) payload.username = updates.username;
        return updateDoc(doc(db, 'chats', chatDoc.id, 'members', uid), payload);
      }),
    );
  } catch {
    // Non-blocking member sync
  }
}

export async function ensureUserProfile(
  firebaseUser: User,
  keys: StoredIdentityKeys,
): Promise<UserPublicProfile> {
  const uid = firebaseUser.uid;
  const userRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'info');

  try {
    const snap = await getDoc(userRef);
    const fingerprint = await computeKeyFingerprint(keys.publicKeyJwk);

    if (!snap.exists()) {
      let pendingName = '';
      let pendingUsername = '';
      try {
        const rawPending = sessionStorage.getItem('gramline_pending_registration');
        if (rawPending) {
          const parsed = JSON.parse(rawPending) as { displayName?: string; username?: string };
          pendingName = (parsed.displayName || '').trim();
          pendingUsername = (parsed.username || '').trim();
          sessionStorage.removeItem('gramline_pending_registration');
        }
      } catch {
        // Ignore malformed sessionStorage
      }

      const displayName = (pendingName || firebaseUser.displayName || 'Пользователь').slice(
        0,
        SCHEMA_LIMITS.DISPLAY_NAME_MAX,
      );
      const emailLocal = (firebaseUser.email || '').split('@')[0] || displayName;
      let username = sanitizeUsername(pendingUsername || emailLocal, uid);
      try {
        const existingClaim = await getDoc(doc(db, 'usernames', username.toLowerCase()));
        if (existingClaim.exists() && existingClaim.data()?.uid !== uid) {
          const suffix = uid.replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 4) || '01';
          username = `${username.slice(0, SCHEMA_LIMITS.USERNAME_MAX - 5)}_${suffix}`;
        }
      } catch {
        // Proceed with generated username if lookup fails
      }
      const avatarColor = pickAvatarColor(uid);

      const isOwnerAdmin =
        (firebaseUser.email || '').trim().toLowerCase() === ADMIN_BOOTSTRAP_EMAIL;
      const expectedRole: UserRole = isOwnerAdmin ? 'admin' : 'user';

      const batch = writeBatch(db);
      batch.set(userRef, {
        uid,
        displayName,
        username,
        usernameLower: username.toLowerCase(),
        bio: 'На связи в Gramline',
        photoURL: (firebaseUser.photoURL || '').slice(0, SCHEMA_LIMITS.PHOTO_URL_MAX),
        avatarColor,
        fontColor: DEFAULT_FONT_COLOR_LIGHT,
        isPremium: false,
        role: expectedRole,
        publicKeyJwk: keys.publicKeyJwk,
        keyFingerprint: fingerprint,
        discoverable: true,
        isOnline: true,
        lastSeen: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(privateRef, {
        uid,
        email: (firebaseUser.email || '').slice(0, 254),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const savedChatId = `saved_${uid}`.slice(0, SCHEMA_LIMITS.ID_MAX);
      const savedAes = await deriveSharedAesKey(keys.privateKeyJwk, keys.publicKeyJwk);
      const savedPreview = await encryptText(savedAes, 'Личные заметки под шифрованием');

      batch.set(doc(db, 'chats', savedChatId), {
        id: savedChatId,
        type: 'saved',
        title: 'Избранное',
        description: 'Зашифрованное личное пространство для заметок и файлов',
        avatarColor: '#7C3AED',
        createdBy: uid,
        participantIds: [uid],
        isEncrypted: true,
        ttlSeconds: 0,
        lastMessageCiphertext: savedPreview.ciphertext.slice(0, SCHEMA_LIMITS.PREVIEW_CIPHERTEXT_MAX),
        lastMessageIv: savedPreview.iv,
        lastMessageSenderId: uid,
        lastMessageSenderName: 'Избранное',
        lastMessageType: 'system',
        lastMessageAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'chats', savedChatId, 'members', uid), {
        uid,
        role: 'owner',
        displayName,
        username,
        avatarColor,
        encryptedRoomKey: '',
        encryptedRoomKeyIv: '',
        keySenderUid: '',
        typingAt: Timestamp.fromMillis(0),
        lastReadAt: serverTimestamp(),
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      void syncUsernameLookup(uid, username);
      const createdSnap = await getDoc(userRef);
      return createdSnap.data() as UserPublicProfile;
    }

    const existing = snap.data() as Partial<UserPublicProfile>;
    const isOwnerAdmin =
      (firebaseUser.email || '').trim().toLowerCase() === ADMIN_BOOTSTRAP_EMAIL;
    const expectedRole: UserRole = isOwnerAdmin ? 'admin' : 'user';
    const normalizedFontColor =
      existing.fontColor && !isForbiddenRedColor(existing.fontColor)
        ? existing.fontColor
        : DEFAULT_FONT_COLOR_LIGHT;
    const normalizedDisplayName =
      (existing.displayName || firebaseUser.displayName || 'Пользователь')
        .trim()
        .slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Пользователь';
    const normalizedUsername =
      existing.username && /^[a-zA-Z0-9_]{3,32}$/.test(existing.username)
        ? existing.username
        : sanitizeUsername(
            existing.username || firebaseUser.email?.split('@')[0] || normalizedDisplayName,
            uid,
          );
    const normalizedUsernameLower = normalizedUsername.toLowerCase();
    const normalizedBio = (existing.bio ?? 'На связи в Gramline').slice(0, SCHEMA_LIMITS.BIO_MAX);
    const normalizedPhotoURL = (existing.photoURL ?? firebaseUser.photoURL ?? '').slice(
      0,
      SCHEMA_LIMITS.PHOTO_URL_MAX,
    );
    const normalizedAvatarColor =
      existing.avatarColor && existing.avatarColor.length >= 3 && existing.avatarColor.length <= 24
        ? existing.avatarColor
        : pickAvatarColor(uid);
    const normalizedDiscoverable =
      typeof existing.discoverable === 'boolean' ? existing.discoverable : true;

    const hasMissingLegacyField =
      existing.isPremium === undefined ||
      !existing.role ||
      !existing.fontColor ||
      !existing.usernameLower ||
      typeof existing.discoverable !== 'boolean' ||
      existing.bio === undefined ||
      existing.photoURL === undefined ||
      !existing.avatarColor ||
      !existing.publicKeyJwk ||
      !existing.keyFingerprint;

    const needsColorOrRoleFix =
      (Boolean(existing.fontColor) && isForbiddenRedColor(existing.fontColor!)) ||
      existing.role !== expectedRole;

    if (hasMissingLegacyField) {
      await updateDoc(userRef, {
        displayName: normalizedDisplayName,
        username: normalizedUsername,
        usernameLower: normalizedUsernameLower,
        bio: normalizedBio,
        photoURL: normalizedPhotoURL,
        avatarColor: normalizedAvatarColor,
        fontColor: normalizedFontColor,
        discoverable: normalizedDiscoverable,
        isPremium: Boolean(existing.isPremium),
        role: expectedRole,
        publicKeyJwk: keys.publicKeyJwk,
        keyFingerprint: fingerprint,
        isOnline: true,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (needsColorOrRoleFix || existing.keyFingerprint !== fingerprint) {
      await updateDoc(userRef, {
        fontColor: normalizedFontColor,
        isPremium: Boolean(existing.isPremium),
        role: expectedRole,
        publicKeyJwk: keys.publicKeyJwk,
        keyFingerprint: fingerprint,
        isOnline: true,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        isOnline: true,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const refreshed = await getDoc(userRef);
    const data = refreshed.data() as UserPublicProfile;
    if (data?.username) {
      void syncUsernameLookup(uid, data.username);
    }
    return {
      ...data,
      fontColor: data.fontColor || normalizedFontColor,
      isPremium: Boolean(data.isPremium),
      role: expectedRole,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function updateUserPresence(uid: string, isOnline: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      isOnline,
      lastSeen: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-critical presence update
  }
}

export async function updateUserUsername(uid: string, rawUsername: string): Promise<string> {
  const parsed = validateUsernameInput(rawUsername);
  if (!parsed.valid) {
    throw new Error(parsed.error || 'Некорректный @username');
  }

  const availability = await checkUsernameAvailability(parsed.clean, uid);
  if (!availability.available) {
    throw new Error(availability.reason || 'Этот @username уже занят');
  }

  try {
    const userRef = doc(db, 'users', uid);
    const existingSnap = await getDoc(userRef);
    const existingData = (existingSnap.data() ?? {}) as Partial<UserPublicProfile>;
    const prevLower = existingData.usernameLower || existingData.username?.toLowerCase();

    await updateDoc(userRef, {
      username: parsed.clean,
      usernameLower: parsed.lower,
      updatedAt: serverTimestamp(),
    });

    await syncUsernameLookup(uid, parsed.clean, prevLower);
    invalidateUserDirectoryCache();
    void syncMemberProfileAcrossChats(uid, { username: parsed.clean });
    return parsed.clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: {
    displayName: string;
    username: string;
    bio: string;
    fontColor: string;
    discoverable: boolean;
    publicKeyJwk?: UserPublicProfile['publicKeyJwk'];
    keyFingerprint?: string;
  },
): Promise<void> {
  const cleanName = updates.displayName.trim().slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX);
  const parsedUsername = validateUsernameInput(updates.username);
  const cleanBio = updates.bio.trim().slice(0, SCHEMA_LIMITS.BIO_MAX);
  const cleanColor = updates.fontColor.trim();

  if (!cleanName) {
    throw new Error('Имя не может быть пустым');
  }
  if (!parsedUsername.valid) {
    throw new Error(`Имя пользователя: ${parsedUsername.error || 'некорректный формат'}`);
  }
  if (isForbiddenRedColor(cleanColor)) {
    throw new Error('Красный цвет шрифта запрещён. Выберите любой другой цвет.');
  }

  const availability = await checkUsernameAvailability(parsedUsername.clean, uid);
  if (!availability.available) {
    throw new Error(availability.reason || 'Этот @username уже занят');
  }

  try {
    const userRef = doc(db, 'users', uid);
    const existingSnap = await getDoc(userRef);
    const existingData = (existingSnap.data() ?? {}) as Partial<UserPublicProfile>;

    const payload: Record<string, unknown> = {
      displayName: cleanName,
      username: parsedUsername.clean,
      usernameLower: parsedUsername.lower,
      bio: cleanBio,
      fontColor: cleanColor,
      discoverable: updates.discoverable,
      updatedAt: serverTimestamp(),
    };
    if (existingData.isPremium === undefined) {
      payload.isPremium = false;
    }
    if (!existingData.role) {
      payload.role = 'user';
    }
    if (updates.publicKeyJwk && updates.keyFingerprint) {
      payload.publicKeyJwk = updates.publicKeyJwk;
      payload.keyFingerprint = updates.keyFingerprint;
    }
    await updateDoc(userRef, payload);
    await syncUsernameLookup(
      uid,
      parsedUsername.clean,
      existingData.usernameLower || existingData.username?.toLowerCase(),
    );
    invalidateUserDirectoryCache();
    void syncMemberProfileAcrossChats(uid, {
      displayName: cleanName,
      username: parsedUsername.clean,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

const DIRECTORY_CACHE_TTL_MS = 30_000;
let directoryCache: {
  uid: string;
  users: UserPublicProfile[];
  fetchedAtMs: number;
} | null = null;

export function invalidateUserDirectoryCache(): void {
  directoryCache = null;
}

export async function fetchAllSearchableUsers(
  currentUid: string,
  options?: { includeSelf?: boolean; forceRefresh?: boolean },
): Promise<UserPublicProfile[]> {
  const includeSelf = Boolean(options?.includeSelf);
  const forceRefresh = Boolean(options?.forceRefresh);

  if (
    !forceRefresh &&
    directoryCache &&
    directoryCache.uid === currentUid &&
    Date.now() - directoryCache.fetchedAtMs < DIRECTORY_CACHE_TTL_MS
  ) {
    return includeSelf
      ? directoryCache.users
      : directoryCache.users.filter((u) => u.uid !== currentUid);
  }

  const queries = [
    query(collection(db, 'users'), where('discoverable', 'in', [true, false]), limit(500)),
    query(collection(db, 'users'), where('role', 'in', ['user', 'admin']), limit(500)),
    query(collection(db, 'users'), where('isPremium', 'in', [true, false]), limit(500)),
  ];

  const settled = await Promise.allSettled(queries.map((q) => getDocs(q)));
  const byUid = new Map<string, UserPublicProfile>();
  let anySucceeded = false;
  let firstError: unknown = null;

  for (const res of settled) {
    if (res.status === 'fulfilled') {
      anySucceeded = true;
      for (const d of res.value.docs) {
        const user = d.data() as UserPublicProfile;
        if (user?.uid) {
          byUid.set(user.uid, user);
        }
      }
    } else if (!firstError) {
      firstError = res.reason;
    }
  }

  if (!anySucceeded && firstError) {
    handleFirestoreError(firstError, OperationType.LIST, 'users');
  }

  const allUsers = Array.from(byUid.values()).sort((a, b) =>
    (a.displayName || a.username || '').localeCompare(b.displayName || b.username || ''),
  );
  directoryCache = {
    uid: currentUid,
    users: allUsers,
    fetchedAtMs: Date.now(),
  };

  return includeSelf ? allUsers : allUsers.filter((u) => u.uid !== currentUid);
}

export async function fetchDiscoverableUsers(
  currentUid: string,
  forceRefresh = false,
): Promise<UserPublicProfile[]> {
  return fetchAllSearchableUsers(currentUid, {
    includeSelf: false,
    forceRefresh,
  });
}

export async function searchUsersByUsername(
  rawQuery: string,
  currentUid: string,
  forceRefresh = false,
): Promise<UserPublicProfile[]> {
  const clean = rawQuery.trim().replace(/^@+/, '');
  const lower = clean.toLowerCase();
  if (!lower) return [];

  const exactLookupPromise = (async (): Promise<UserPublicProfile | null> => {
    if (!/^[a-z0-9_]{3,32}$/.test(lower)) return null;
    const lookupSnap = await getDoc(doc(db, 'usernames', lower));
    if (!lookupSnap.exists()) return null;
    const targetUid = lookupSnap.data()?.uid as string | undefined;
    if (!targetUid) return null;
    const userSnap = await getDoc(doc(db, 'users', targetUid));
    return userSnap.exists() ? (userSnap.data() as UserPublicProfile) : null;
  })();

  const directoryPromise = fetchAllSearchableUsers(currentUid, {
    includeSelf: true,
    forceRefresh,
  });

  const [exactRes, dirRes] = await Promise.allSettled([
    exactLookupPromise,
    directoryPromise,
  ]);

  const byUid = new Map<string, UserPublicProfile>();
  let anySucceeded = false;
  let firstError: unknown = null;

  if (exactRes.status === 'fulfilled') {
    const exactUser = exactRes.value;
    if (exactUser?.uid) {
      anySucceeded = true;
      byUid.set(exactUser.uid, exactUser);
    }
  } else {
    firstError = exactRes.reason;
  }

  if (dirRes.status === 'fulfilled') {
    anySucceeded = true;
    for (const user of dirRes.value) {
      if (!user?.uid) continue;
      const uname = (user.usernameLower || user.username || '').toLowerCase();
      const dname = (user.displayName || '').toLowerCase();
      const uidLower = user.uid.toLowerCase();
      const matches =
        uname.includes(lower) ||
        dname.includes(lower) ||
        (lower.length >= 6 && uidLower === lower);
      if (!matches) continue;
      if (user.uid === currentUid && uname !== lower) continue;
      byUid.set(user.uid, user);
    }
  } else if (!firstError) {
    firstError = dirRes.reason;
  }

  if (!anySucceeded && firstError) {
    handleFirestoreError(firstError, OperationType.LIST, 'users');
  }

  return Array.from(byUid.values()).sort((a, b) => {
    const aUname = (a.usernameLower || a.username || '').toLowerCase();
    const bUname = (b.usernameLower || b.username || '').toLowerCase();
    const aDname = (a.displayName || '').toLowerCase();
    const bDname = (b.displayName || '').toLowerCase();
    const aRank =
      aUname === lower
        ? 0
        : aUname.startsWith(lower)
          ? 1
          : aDname.startsWith(lower)
            ? 2
            : 3;
    const bRank =
      bUname === lower
        ? 0
        : bUname.startsWith(lower)
          ? 1
          : bDname.startsWith(lower)
            ? 2
            : 3;
    if (aRank !== bRank) return aRank - bRank;
    if (a.uid === currentUid) return 1;
    if (b.uid === currentUid) return -1;
    return (a.username || a.displayName || '').localeCompare(b.username || b.displayName || '');
  });
}

export async function fetchAllUsersForAdmin(): Promise<UserPublicProfile[]> {
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserPublicProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function adminSetUserPremium(targetUid: string, isPremium: boolean): Promise<void> {
  try {
    const userRef = doc(db, 'users', targetUid);
    const snap = await getDoc(userRef);
    const existingData = (snap.data() ?? {}) as Partial<UserPublicProfile>;
    const payload: Record<string, unknown> = {
      isPremium,
      updatedAt: serverTimestamp(),
    };
    if (existingData.role !== 'admin' && existingData.role !== 'user') {
      payload.role = 'user';
    }
    if (!existingData.fontColor || isForbiddenRedColor(existingData.fontColor)) {
      payload.fontColor = DEFAULT_FONT_COLOR_LIGHT;
    }
    await updateDoc(userRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function fetchUserProfile(uid: string): Promise<UserPublicProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserPublicProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }
}

export async function findOrCreateDirectChat(
  currentUser: UserPublicProfile,
  peerUser: UserPublicProfile,
  myKeys: StoredIdentityKeys,
  isSecret: boolean,
): Promise<string> {
  if (peerUser.uid === currentUser.uid) {
    await createOrEnsureSavedChat(currentUser, myKeys);
    return `saved_${currentUser.uid}`.slice(0, SCHEMA_LIMITS.ID_MAX);
  }
  if (!peerUser.publicKeyJwk?.x || !peerUser.publicKeyJwk?.y) {
    throw new Error('У выбранного пользователя ещё не настроен ключ шифрования.');
  }

  const sorted = [currentUser.uid, peerUser.uid].sort();
  const chatId = isSecret
    ? generateRandomId('secret')
    : `direct_${sorted[0]}_${sorted[1]}`.slice(0, SCHEMA_LIMITS.ID_MAX);

  const chatRef = doc(db, 'chats', chatId);
  try {
    if (!isSecret) {
      const existingSnap = await getDoc(chatRef);
      if (existingSnap.exists()) {
        return chatId;
      }
    }

    const myName = (currentUser.displayName || 'Пользователь').trim().slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Пользователь';
    const peerName = (peerUser.displayName || 'Пользователь').trim().slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Пользователь';
    const myColor = (currentUser.avatarColor && currentUser.avatarColor.length >= 3 ? currentUser.avatarColor : '#7C3AED').slice(0, 24);
    const peerColor = (peerUser.avatarColor && peerUser.avatarColor.length >= 3 ? peerUser.avatarColor : '#7C3AED').slice(0, 24);
    const myUsername = (currentUser.username || '').slice(0, SCHEMA_LIMITS.USERNAME_MAX);
    const peerUsername = (peerUser.username || '').slice(0, SCHEMA_LIMITS.USERNAME_MAX);

    const sharedKey = await deriveSharedAesKey(myKeys.privateKeyJwk, peerUser.publicKeyJwk);
    const introPlaintext = isSecret
      ? 'Секретный чат создан · Сквозное шифрование ECDH P-256 + AES-256-GCM'
      : 'Диалог открыт · Сообщения защищены сквозным шифрованием';
    const encryptedIntro = await encryptText(sharedKey, introPlaintext);

    const batch = writeBatch(db);
    batch.set(chatRef, {
      id: chatId,
      type: isSecret ? 'secret' : 'direct',
      title: peerName.slice(0, SCHEMA_LIMITS.CHAT_TITLE_MAX),
      description: isSecret
        ? 'Секретный E2EE-чат с таймером самоуничтожения'
        : 'Личная зашифрованная переписка',
      avatarColor: peerColor,
      createdBy: currentUser.uid,
      participantIds: [currentUser.uid, peerUser.uid],
      isEncrypted: true,
      ttlSeconds: 0,
      lastMessageCiphertext: encryptedIntro.ciphertext.slice(0, SCHEMA_LIMITS.PREVIEW_CIPHERTEXT_MAX),
      lastMessageIv: encryptedIntro.iv,
      lastMessageSenderId: currentUser.uid,
      lastMessageSenderName: myName,
      lastMessageType: 'system',
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const zeroTs = Timestamp.fromMillis(0);
    batch.set(doc(db, 'chats', chatId, 'members', currentUser.uid), {
      uid: currentUser.uid,
      role: 'owner',
      displayName: myName,
      username: myUsername,
      avatarColor: myColor,
      encryptedRoomKey: '',
      encryptedRoomKeyIv: '',
      keySenderUid: '',
      typingAt: zeroTs,
      lastReadAt: serverTimestamp(),
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'chats', chatId, 'members', peerUser.uid), {
      uid: peerUser.uid,
      role: 'member',
      displayName: peerName,
      username: peerUsername,
      avatarColor: peerColor,
      encryptedRoomKey: '',
      encryptedRoomKeyIv: '',
      keySenderUid: '',
      typingAt: zeroTs,
      lastReadAt: zeroTs,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const welcomeMsgId = generateRandomId('msg');
    batch.set(doc(db, 'chats', chatId, 'messages', welcomeMsgId), {
      id: welcomeMsgId,
      chatId,
      senderId: currentUser.uid,
      senderName: myName,
      isFromBot: false,
      type: 'system',
      isEncrypted: true,
      ciphertext: encryptedIntro.ciphertext,
      iv: encryptedIntro.iv,
      algorithm: 'ECDH-P256-AES256-GCM',
      senderKeyFingerprint: myKeys.fingerprint,
      plaintextFallback: '',
      replyToId: '',
      replyToSender: '',
      replyToCiphertext: '',
      replyToIv: '',
      mediaMeta: { mimeType: '', fileName: '', fileSize: 0, durationSec: 0 },
      reactions: {},
      edited: false,
      deleted: false,
      expiresAtMs: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return chatId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chats/${chatId}`);
  }
}

export async function createGroupChat(
  currentUser: UserPublicProfile,
  myKeys: StoredIdentityKeys,
  title: string,
  description: string,
  peers: UserPublicProfile[],
): Promise<string> {
  const chatId = generateRandomId('grp');
  const cleanTitle = title.trim().slice(0, SCHEMA_LIMITS.CHAT_TITLE_MAX) || 'Новая группа';
  const cleanDesc = description.trim().slice(0, SCHEMA_LIMITS.CHAT_DESC_MAX);
  const uniquePeers = peers.filter(
    (p, idx, arr) => p.uid !== currentUser.uid && arr.findIndex((x) => x.uid === p.uid) === idx,
  );
  const allMembers = [currentUser, ...uniquePeers].slice(0, SCHEMA_LIMITS.MAX_PARTICIPANTS);
  const participantIds = allMembers.map((m) => m.uid);
  const myName = (currentUser.displayName || 'Пользователь').trim().slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Пользователь';

  for (const member of allMembers) {
    if (!member.publicKeyJwk?.x || !member.publicKeyJwk?.y) {
      throw new Error(`У пользователя ${member.displayName || member.username} не настроен ключ шифрования.`);
    }
  }

  try {
    const roomKey = await generateGroupRoomKey();
    const roomKeyB64 = await exportAesKeyBase64(roomKey);
    const introPlaintext = `Группа «${cleanTitle}» создана · Ключ шифрования распределён (${allMembers.length} уч.)`;
    const encryptedIntro = await encryptText(roomKey, introPlaintext);

    const batch = writeBatch(db);
    batch.set(doc(db, 'chats', chatId), {
      id: chatId,
      type: 'group',
      title: cleanTitle,
      description: cleanDesc,
      avatarColor: pickAvatarColor(chatId),
      createdBy: currentUser.uid,
      participantIds,
      isEncrypted: true,
      ttlSeconds: 0,
      lastMessageCiphertext: encryptedIntro.ciphertext.slice(0, SCHEMA_LIMITS.PREVIEW_CIPHERTEXT_MAX),
      lastMessageIv: encryptedIntro.iv,
      lastMessageSenderId: currentUser.uid,
      lastMessageSenderName: myName,
      lastMessageType: 'system',
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const zeroTs = Timestamp.fromMillis(0);
    for (const member of allMembers) {
      const pairwiseKey = await deriveSharedAesKey(myKeys.privateKeyJwk, member.publicKeyJwk);
      const wrapped = await encryptText(pairwiseKey, roomKeyB64);
      const memberName = (member.displayName || 'Пользователь').trim().slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Пользователь';
      const memberUsername = (member.username || '').slice(0, SCHEMA_LIMITS.USERNAME_MAX);
      const memberColor = (member.avatarColor && member.avatarColor.length >= 3 ? member.avatarColor : '#7C3AED').slice(0, 24);

      batch.set(doc(db, 'chats', chatId, 'members', member.uid), {
        uid: member.uid,
        role: member.uid === currentUser.uid ? 'owner' : 'member',
        displayName: memberName,
        username: memberUsername,
        avatarColor: memberColor,
        encryptedRoomKey: wrapped.ciphertext,
        encryptedRoomKeyIv: wrapped.iv,
        keySenderUid: currentUser.uid,
        typingAt: zeroTs,
        lastReadAt: member.uid === currentUser.uid ? serverTimestamp() : zeroTs,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const msgId = generateRandomId('msg');
    batch.set(doc(db, 'chats', chatId, 'messages', msgId), {
      id: msgId,
      chatId,
      senderId: currentUser.uid,
      senderName: myName,
      isFromBot: false,
      type: 'system',
      isEncrypted: true,
      ciphertext: encryptedIntro.ciphertext,
      iv: encryptedIntro.iv,
      algorithm: 'AES256-GCM-GROUP',
      senderKeyFingerprint: myKeys.fingerprint,
      plaintextFallback: '',
      replyToId: '',
      replyToSender: '',
      replyToCiphertext: '',
      replyToIv: '',
      mediaMeta: { mimeType: '', fileName: '', fileSize: 0, durationSec: 0 },
      reactions: {},
      edited: false,
      deleted: false,
      expiresAtMs: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return chatId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chats/${chatId}`);
  }
}

export async function createOrEnsureSavedChat(
  user: UserPublicProfile,
  keys: StoredIdentityKeys,
): Promise<void> {
  const savedChatId = `saved_${user.uid}`.slice(0, SCHEMA_LIMITS.ID_MAX);
  const snap = await getDoc(doc(db, 'chats', savedChatId));
  if (snap.exists()) return;

  const savedAes = await deriveSharedAesKey(keys.privateKeyJwk, keys.publicKeyJwk);
  const savedPreview = await encryptText(savedAes, 'Личные заметки под шифрованием');
  const batch = writeBatch(db);
  batch.set(doc(db, 'chats', savedChatId), {
    id: savedChatId,
    type: 'saved',
    title: 'Избранное',
    description: 'Зашифрованное личное пространство для заметок и файлов',
    avatarColor: '#7C3AED',
    createdBy: user.uid,
    participantIds: [user.uid],
    isEncrypted: true,
    ttlSeconds: 0,
    lastMessageCiphertext: savedPreview.ciphertext.slice(0, SCHEMA_LIMITS.PREVIEW_CIPHERTEXT_MAX),
    lastMessageIv: savedPreview.iv,
    lastMessageSenderId: user.uid,
    lastMessageSenderName: 'Избранное',
    lastMessageType: 'system',
    lastMessageAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'chats', savedChatId, 'members', user.uid), {
    uid: user.uid,
    role: 'owner',
    displayName: user.displayName,
    username: user.username,
    avatarColor: user.avatarColor,
    encryptedRoomKey: '',
    encryptedRoomKeyIv: '',
    keySenderUid: '',
    typingAt: Timestamp.fromMillis(0),
    lastReadAt: serverTimestamp(),
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function ensureMotherBotChat(
  user: UserPublicProfile,
  keys: StoredIdentityKeys,
): Promise<string> {
  const chatId = `bot_mother_${user.uid}`.slice(0, SCHEMA_LIMITS.ID_MAX);
  const chatRef = doc(db, 'chats', chatId);
  const snap = await getDoc(chatRef);
  if (snap.exists()) return chatId;

  const selfAes = await deriveSharedAesKey(keys.privateKeyJwk, keys.publicKeyJwk);
  const welcomeText =
    'Привет! Я @Mother — официальный конструктор ботов в Gramline.\n' +
    'Команды:\n' +
    '/newbot — создать нового бота и получить токен\n' +
    '/mybots — список ваших ботов и управление токенами\n' +
    '/help — справка';
  const enc = await encryptText(selfAes, welcomeText);

  const batch = writeBatch(db);
  batch.set(chatRef, {
    id: chatId,
    type: 'bot',
    title: 'Mother',
    description: 'BotFather для Gramline · Создание ботов и выдача токенов',
    avatarColor: '#6D28D9',
    createdBy: user.uid,
    participantIds: [user.uid],
    isEncrypted: true,
    ttlSeconds: 0,
    lastMessageCiphertext: enc.ciphertext.slice(0, SCHEMA_LIMITS.PREVIEW_CIPHERTEXT_MAX),
    lastMessageIv: enc.iv,
    lastMessageSenderId: user.uid,
    lastMessageSenderName: '@Mother',
    lastMessageType: 'text',
    lastMessageAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'chats', chatId, 'members', user.uid), {
    uid: user.uid,
    role: 'owner',
    displayName: user.displayName,
    username: user.username,
    avatarColor: user.avatarColor,
    encryptedRoomKey: '',
    encryptedRoomKeyIv: '',
    keySenderUid: '',
    typingAt: Timestamp.fromMillis(0),
    lastReadAt: serverTimestamp(),
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  const msgId = generateRandomId('msg');
  batch.set(doc(db, 'chats', chatId, 'messages', msgId), {
    id: msgId,
    chatId,
    senderId: user.uid,
    senderName: '@Mother',
    isFromBot: true,
    type: 'text',
    isEncrypted: true,
    ciphertext: enc.ciphertext,
    iv: enc.iv,
    algorithm: 'ECDH-P256-AES256-GCM',
    senderKeyFingerprint: keys.fingerprint,
    plaintextFallback: '',
    replyToId: '',
    replyToSender: '',
    replyToCiphertext: '',
    replyToIv: '',
    mediaMeta: { mimeType: '', fileName: '', fileSize: 0, durationSec: 0 },
    reactions: {},
    edited: false,
    deleted: false,
    expiresAtMs: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  return chatId;
}

export async function openCustomBotChat(
  user: UserPublicProfile,
  keys: StoredIdentityKeys,
  bot: CreatedBot,
): Promise<string> {
  const chatId = `bot_${bot.id}_${user.uid}`.slice(0, SCHEMA_LIMITS.ID_MAX);
  const chatRef = doc(db, 'chats', chatId);
  const snap = await getDoc(chatRef);
  if (snap.exists()) return chatId;

  const selfAes = await deriveSharedAesKey(keys.privateKeyJwk, keys.publicKeyJwk);
  const intro = bot.greeting || `Привет! Я бот ${bot.name} (@${bot.username}).`;
  const enc = await encryptText(selfAes, intro);

  const batch = writeBatch(db);
  batch.set(chatRef, {
    id: chatId,
    type: 'bot',
    title: `${bot.name}`,
    description: `@${bot.username} · ${bot.description || 'Пользовательский бот'}`,
    avatarColor: '#18181B',
    createdBy: user.uid,
    participantIds: [user.uid],
    isEncrypted: true,
    ttlSeconds: 0,
    lastMessageCiphertext: enc.ciphertext.slice(0, SCHEMA_LIMITS.PREVIEW_CIPHERTEXT_MAX),
    lastMessageIv: enc.iv,
    lastMessageSenderId: user.uid,
    lastMessageSenderName: `@${bot.username}`,
    lastMessageType: 'text',
    lastMessageAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'chats', chatId, 'members', user.uid), {
    uid: user.uid,
    role: 'owner',
    displayName: user.displayName,
    username: user.username,
    avatarColor: user.avatarColor,
    encryptedRoomKey: '',
    encryptedRoomKeyIv: '',
    keySenderUid: '',
    typingAt: Timestamp.fromMillis(0),
    lastReadAt: serverTimestamp(),
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  const msgId = generateRandomId('msg');
  batch.set(doc(db, 'chats', chatId, 'messages', msgId), {
    id: msgId,
    chatId,
    senderId: user.uid,
    senderName: `@${bot.username}`,
    isFromBot: true,
    type: 'text',
    isEncrypted: true,
    ciphertext: enc.ciphertext,
    iv: enc.iv,
    algorithm: 'ECDH-P256-AES256-GCM',
    senderKeyFingerprint: keys.fingerprint,
    plaintextFallback: '',
    replyToId: '',
    replyToSender: '',
    replyToCiphertext: '',
    replyToIv: '',
    mediaMeta: { mimeType: '', fileName: '', fileSize: 0, durationSec: 0 },
    reactions: {},
    edited: false,
    deleted: false,
    expiresAtMs: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  return chatId;
}

export async function resolveChatAesKey(
  chat: Chat,
  myUid: string,
  myKeys: StoredIdentityKeys,
  members: ChatMember[],
  usersById: Record<string, UserPublicProfile>,
): Promise<CryptoKey | null> {
  try {
    if (chat.type === 'saved' || chat.type === 'bot') {
      return deriveSharedAesKey(myKeys.privateKeyJwk, myKeys.publicKeyJwk);
    }

    if (chat.type === 'direct' || chat.type === 'secret') {
      const peerUid = chat.participantIds.find((id) => id !== myUid) ?? myUid;
      let peerProfile = usersById[peerUid];
      if (!peerProfile) {
        const fetched = await fetchUserProfile(peerUid);
        if (fetched) peerProfile = fetched;
      }
      if (!peerProfile?.publicKeyJwk) return null;
      return deriveSharedAesKey(myKeys.privateKeyJwk, peerProfile.publicKeyJwk);
    }

    if (chat.type === 'group') {
      let myMember = members.find((m) => m.uid === myUid);
      if (!myMember) {
        const memberSnap = await getDoc(doc(db, 'chats', chat.id, 'members', myUid));
        if (memberSnap.exists()) {
          myMember = memberSnap.data() as ChatMember;
        }
      }
      if (!myMember?.encryptedRoomKey || !myMember?.encryptedRoomKeyIv || !myMember?.keySenderUid) {
        return null;
      }
      let senderProfile = usersById[myMember.keySenderUid];
      if (!senderProfile) {
        const fetched = await fetchUserProfile(myMember.keySenderUid);
        if (fetched) senderProfile = fetched;
      }
      if (!senderProfile?.publicKeyJwk) return null;

      const pairwiseKey = await deriveSharedAesKey(myKeys.privateKeyJwk, senderProfile.publicKeyJwk);
      const { decryptText } = await import('./crypto');
      const rawRoomKeyB64 = await decryptText(
        pairwiseKey,
        myMember.encryptedRoomKey,
        myMember.encryptedRoomKeyIv,
      );
      return importAesKeyBase64(rawRoomKeyB64);
    }

    return null;
  } catch {
    return null;
  }
}

export async function sendEncryptedMessage(params: {
  chat: Chat;
  aesKey: CryptoKey;
  sender: UserPublicProfile;
  myFingerprint: string;
  type: MessageType;
  plaintext: string;
  previewText: string;
  isFromBot?: boolean;
  senderDisplayNameOverride?: string;
  mediaMeta?: MediaMeta;
  replyTo?: {
    id: string;
    senderName: string;
    previewText: string;
  };
}): Promise<void> {
  const {
    chat,
    aesKey,
    sender,
    myFingerprint,
    type,
    plaintext,
    previewText,
    isFromBot = false,
    senderDisplayNameOverride,
    mediaMeta,
    replyTo,
  } = params;
  const msgId = generateRandomId('msg');
  const algorithm = chat.type === 'group' ? 'AES256-GCM-GROUP' : 'ECDH-P256-AES256-GCM';
  const displaySender = (senderDisplayNameOverride || sender.displayName).slice(
    0,
    SCHEMA_LIMITS.DISPLAY_NAME_MAX,
  );

  try {
    const encryptedBody = await encryptText(aesKey, plaintext);
    if (encryptedBody.ciphertext.length > SCHEMA_LIMITS.CIPHERTEXT_MAX) {
      throw new Error('Зашифрованное сообщение превышает допустимый размер');
    }

    const encryptedPreview = await encryptText(aesKey, previewText.slice(0, 120));
    let replyToCiphertext = '';
    let replyToIv = '';
    if (replyTo) {
      const encReply = await encryptText(aesKey, replyTo.previewText.slice(0, 140));
      replyToCiphertext = encReply.ciphertext.slice(0, SCHEMA_LIMITS.PREVIEW_CIPHERTEXT_MAX);
      replyToIv = encReply.iv;
    }

    const expiresAtMs = chat.ttlSeconds > 0 ? Date.now() + chat.ttlSeconds * 1000 : 0;

    const batch = writeBatch(db);
    batch.set(doc(db, 'chats', chat.id, 'messages', msgId), {
      id: msgId,
      chatId: chat.id,
      senderId: sender.uid,
      senderName: displaySender,
      isFromBot,
      type,
      isEncrypted: true,
      ciphertext: encryptedBody.ciphertext,
      iv: encryptedBody.iv,
      algorithm,
      senderKeyFingerprint: myFingerprint,
      plaintextFallback: '',
      replyToId: replyTo?.id ?? '',
      replyToSender: (replyTo?.senderName ?? '').slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      replyToCiphertext,
      replyToIv,
      mediaMeta: mediaMeta ?? { mimeType: '', fileName: '', fileSize: 0, durationSec: 0 },
      reactions: {},
      edited: false,
      deleted: false,
      expiresAtMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'chats', chat.id), {
      lastMessageCiphertext: encryptedPreview.ciphertext.slice(0, SCHEMA_LIMITS.PREVIEW_CIPHERTEXT_MAX),
      lastMessageIv: encryptedPreview.iv,
      lastMessageSenderId: sender.uid,
      lastMessageSenderName: displaySender,
      lastMessageType: type,
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chats/${chat.id}/messages/${msgId}`);
  }
}

export async function editEncryptedMessage(
  chatId: string,
  messageId: string,
  aesKey: CryptoKey,
  newPlaintext: string,
): Promise<void> {
  try {
    const encrypted = await encryptText(aesKey, newPlaintext);
    if (encrypted.ciphertext.length > SCHEMA_LIMITS.CIPHERTEXT_MAX) {
      throw new Error('Зашифрованное сообщение превышает допустимый размер');
    }
    await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), {
      ciphertext: encrypted.ciphertext,
      iv: encrypted.iv,
      edited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chatId}/messages/${messageId}`);
  }
}

export async function softDeleteMessage(chatId: string, messageId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'chats', chatId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `chats/${chatId}/messages/${messageId}`);
  }
}

export async function toggleMessageReaction(
  chatId: string,
  message: ChatMessage,
  uid: string,
  emoji: string,
): Promise<void> {
  try {
    const nextReactions = { ...message.reactions };
    if (nextReactions[uid] === emoji) {
      delete nextReactions[uid];
    } else {
      nextReactions[uid] = emoji;
    }
    await updateDoc(doc(db, 'chats', chatId, 'messages', message.id), {
      reactions: nextReactions,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chatId}/messages/${message.id}`);
  }
}

export async function updateChatTtl(chatId: string, ttlSeconds: number): Promise<void> {
  try {
    await updateDoc(doc(db, 'chats', chatId), {
      ttlSeconds: Math.max(0, Math.min(SCHEMA_LIMITS.TTL_MAX, Math.round(ttlSeconds))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chatId}`);
  }
}

export async function markChatRead(chatId: string, uid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'chats', chatId, 'members', uid), {
      lastReadAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore benign race
  }
}

export async function updateTypingIndicator(chatId: string, uid: string, isTyping: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'chats', chatId, 'members', uid), {
      typingAt: isTyping ? serverTimestamp() : Timestamp.fromMillis(0),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore typing cursor failures
  }
}

export async function logCallSystemMessage(
  chat: Chat,
  aesKey: CryptoKey | null,
  sender: UserPublicProfile,
  myFingerprint: string,
  text: string,
): Promise<void> {
  if (!aesKey) return;
  try {
    await sendEncryptedMessage({
      chat,
      aesKey,
      sender,
      myFingerprint,
      type: 'call',
      plaintext: text,
      previewText: text,
    });
  } catch {
    // Non-blocking
  }
}

/* ============================================================================
 * @Mother BotFather Registry Operations
 * ========================================================================= */
export async function createBotInRegistry(
  ownerUid: string,
  params: { name: string; username: string; description: string; greeting?: string },
): Promise<CreatedBot> {
  const rawUser = params.username.trim().replace(/^@/, '').replace(/[^a-zA-Z0-9_]/g, '_');
  const finalUsername = rawUser.toLowerCase().endsWith('_bot')
    ? rawUser.slice(0, 32)
    : `${rawUser.slice(0, 28)}_bot`;

  if (finalUsername.length < 4) {
    throw new Error('Username бота должен быть не короче 4 символов');
  }

  const botId = generateRandomId('bot');
  const token = generateBotToken();

  try {
    await setDoc(doc(db, 'bots', botId), {
      id: botId,
      ownerUid,
      name: params.name.trim().slice(0, SCHEMA_LIMITS.BOT_NAME_MAX) || 'My Bot',
      username: finalUsername,
      usernameLower: finalUsername.toLowerCase(),
      description: params.description.trim().slice(0, SCHEMA_LIMITS.BOT_DESC_MAX),
      token,
      greeting: (params.greeting || `Привет! Я бот ${params.name.trim()}.`).slice(0, 400),
      commands: {
        '/start': 'Запустить бота и показать приветствие',
        '/help': 'Показать список доступных команд',
        '/info': 'Информация о боте в Gramline',
      },
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(doc(db, 'bots', botId));
    return snap.data() as CreatedBot;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `bots/${botId}`);
  }
}

export async function fetchMyBots(ownerUid: string): Promise<CreatedBot[]> {
  try {
    const q = query(collection(db, 'bots'), where('ownerUid', '==', ownerUid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CreatedBot);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'bots');
  }
}

export async function fetchActiveBots(): Promise<CreatedBot[]> {
  try {
    const q = query(collection(db, 'bots'), where('isActive', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CreatedBot);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'bots');
  }
}

export async function regenerateBotToken(botId: string): Promise<string> {
  const newToken = generateBotToken();
  try {
    await updateDoc(doc(db, 'bots', botId), {
      token: newToken,
      updatedAt: serverTimestamp(),
    });
    return newToken;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bots/${botId}`);
  }
}

export async function updateBotDetails(
  botId: string,
  updates: { name: string; description: string; greeting: string; commands: Record<string, string> },
): Promise<void> {
  const cleanName = updates.name.trim().slice(0, SCHEMA_LIMITS.BOT_NAME_MAX);
  if (!cleanName) {
    throw new Error('Введите имя бота');
  }
  try {
    await updateDoc(doc(db, 'bots', botId), {
      name: cleanName,
      description: updates.description.trim().slice(0, SCHEMA_LIMITS.BOT_DESC_MAX),
      greeting: updates.greeting.trim().slice(0, 400),
      commands: updates.commands,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bots/${botId}`);
  }
}

export async function deleteBotById(botId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'bots', botId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `bots/${botId}`);
  }
}

/* ============================================================================
 * SFW Videos Feed Operations (Strictly No 18+ / Pornography / Hentai)
 * ========================================================================= */
export async function publishVideoPost(params: {
  author: UserPublicProfile;
  title: string;
  description: string;
  sourceType: 'data' | 'url';
  videoUrl: string;
  adultContentAttested: boolean;
}): Promise<string> {
  if (!params.adultContentAttested) {
    throw new Error('Подтвердите отсутствие контента 18+, порнографии и хентая');
  }
  const cleanTitle = params.title.trim().slice(0, SCHEMA_LIMITS.VIDEO_TITLE_MAX);
  const cleanDesc = params.description.trim().slice(0, SCHEMA_LIMITS.VIDEO_DESC_MAX);
  if (!cleanTitle) {
    throw new Error('Введите название видео');
  }
  if (hasForbiddenAdultContent(`${cleanTitle} ${cleanDesc} ${params.videoUrl}`)) {
    throw new Error('Публикация отклонена: контент 18+, порнография и хентай запрещены');
  }
  if (params.sourceType === 'url' && !/^https:\/\/.+/i.test(params.videoUrl.trim())) {
    throw new Error('Ссылка на видео должна начинаться с https://');
  }
  if (params.videoUrl.length > SCHEMA_LIMITS.VIDEO_URL_MAX) {
    throw new Error('Видео слишком большое для загрузки (лимит ~550 КБ для файла или используйте HTTPS-ссылку)');
  }

  const videoId = generateRandomId('vid');
  try {
    await setDoc(doc(db, 'videos', videoId), {
      id: videoId,
      authorUid: params.author.uid,
      authorName: params.author.displayName.slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      authorUsername: params.author.username,
      authorIsPremium: Boolean(params.author.isPremium),
      title: cleanTitle,
      description: cleanDesc,
      sourceType: params.sourceType,
      videoUrl: params.videoUrl.trim(),
      adultContentAttested: true,
      likes: {},
      reports: {},
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return videoId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `videos/${videoId}`);
  }
}

export async function toggleVideoLike(video: VideoPost, uid: string): Promise<void> {
  try {
    const nextLikes = { ...video.likes };
    if (nextLikes[uid]) {
      delete nextLikes[uid];
    } else {
      nextLikes[uid] = true;
    }
    await updateDoc(doc(db, 'videos', video.id), {
      likes: nextLikes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `videos/${video.id}`);
  }
}

export async function reportVideoPost(
  video: VideoPost,
  uid: string,
  reason: string,
): Promise<void> {
  try {
    const nextReports = { ...video.reports, [uid]: reason.slice(0, 120) };
    await updateDoc(doc(db, 'videos', video.id), {
      reports: nextReports,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `videos/${video.id}`);
  }
}

export async function deleteVideoPost(videoId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'videos', videoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `videos/${videoId}`);
  }
}

export async function fetchVideosFeed(): Promise<VideoPost[]> {
  try {
    const q = query(
      collection(db, 'videos'),
      where('adultContentAttested', '==', true),
      limit(40),
    );
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => d.data() as VideoPost);
    list.sort((a, b) => {
      const msA = a.createdAt && typeof a.createdAt.toMillis === 'function' ? a.createdAt.toMillis() : 0;
      const msB = b.createdAt && typeof b.createdAt.toMillis === 'function' ? b.createdAt.toMillis() : 0;
      return msB - msA;
    });
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'videos');
  }
}
