import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { Lock, MessageSquarePlus } from 'lucide-react';
import { AddStoryModal } from './components/AddStoryModal';
import { AdminPanelModal } from './components/AdminPanelModal';
import { AuthScreen } from './components/AuthScreen';
import { SuperNovaLogo, SuperNovaTitle } from './components/BrandMark';
import { CallOverlay, type ActiveCallIntent } from './components/CallOverlay';
import { ChatInfoDrawer } from './components/ChatInfoDrawer';
import { ChatView } from './components/ChatView';
import {
  EncryptionInspectorModal,
  NewChatModal,
  ProfileSettingsModal,
  UsernameModal,
} from './components/Modals';
import { MotherBotModal } from './components/MotherBotModal';
import { Sidebar } from './components/Sidebar';
import { StoryViewerModal } from './components/StoryViewerModal';
import { VideosView } from './components/VideosView';
import {
  DEFAULT_FONT_COLOR_DARK,
  DEFAULT_FONT_COLOR_LIGHT,
  isForbiddenRedColor,
} from './lib/colors';
import {
  computeSharedSafetyCode,
  decryptText,
  getOrCreateLocalIdentityKeys,
  type StoredIdentityKeys,
} from './lib/crypto';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './lib/firebase';
import {
  createBotInRegistry,
  createGroupChat,
  createOrEnsureSavedChat,
  deleteVideoPost,
  editEncryptedMessage,
  ensureMotherBotChat,
  ensureUserProfile,
  fetchActiveBots,
  fetchDiscoverableUsers,
  fetchMyBots,
  fetchUserProfile,
  fetchVideosFeed,
  findOrCreateDirectChat,
  isUserAdmin,
  logCallSystemMessage,
  markChatRead,
  openCustomBotChat,
  publishVideoPost,
  reportVideoPost,
  resolveChatAesKey,
  sendEncryptedMessage,
  softDeleteMessage,
  toggleMessageReaction,
  toggleVideoLike,
  updateChatTtl,
  updateTypingIndicator,
  updateUserPresence,
  updateUserProfile,
  updateUserUsername,
} from './lib/messengerService';
import type {
  CallSession,
  CallType,
  Chat,
  ChatMember,
  ChatMessage,
  CreatedBot,
  DecryptedMessage,
  UserPublicProfile,
  VideoPost,
} from './types/messenger';

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    const saved = localStorage.getItem('gramline_theme');
    if (saved) return saved === 'dark';
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [currentUser, setCurrentUser] = useState<UserPublicProfile | null>(null);
  const [identityKeys, setIdentityKeys] = useState<StoredIdentityKeys | null>(null);
  const [initError, setInitError] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<'chats' | 'videos'>('chats');
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [usersById, setUsersById] = useState<Record<string, UserPublicProfile>>({});
  const [discoverableUsers, setDiscoverableUsers] = useState<UserPublicProfile[]>([]);
  const [activeBots, setActiveBots] = useState<CreatedBot[]>([]);
  const [chatKeysMap, setChatKeysMap] = useState<Record<string, CryptoKey>>({});
  const [chatPreviews, setChatPreviews] = useState<Record<string, string>>({});
  const [unreadMap, setUnreadMap] = useState<Record<string, boolean>>({});

  const [activeMembers, setActiveMembers] = useState<ChatMember[]>([]);
  const [rawMessages, setRawMessages] = useState<ChatMessage[]>([]);
  const [decryptedMessages, setDecryptedMessages] = useState<DecryptedMessage[]>([]);
  const [safetyCode, setSafetyCode] = useState<{ hex: string; emojis: string[] } | null>(null);

  const [showInfoDrawer, setShowInfoDrawer] = useState(false);
  const [showNewChatModal, setShowNewChatModal] = useState(false);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showUsernameModal, setShowUsernameModal] = useState(false);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [showMotherModal, setShowMotherModal] = useState(false);
  const [videos, setVideos] = useState<VideoPost[]>([]);
  const [videosLoading, setVideosLoading] = useState(false);
  const [showAddStory, setShowAddStory] = useState(false);
  const [storyViewerIndex, setStoryViewerIndex] = useState<number | null>(null);
  const [inspectorMsg, setInspectorMsg] = useState<DecryptedMessage | null | undefined>(undefined);
  const [activeCall, setActiveCall] = useState<ActiveCallIntent | null>(null);

  const lastReadMarkedRef = useRef<string>('');
  const chatKeysRef = useRef<Record<string, CryptoKey>>({});
  const chatKeyTokenRef = useRef<Record<string, string>>({});
  const lastSeenChatMsgMsRef = useRef<Record<string, number>>({});
  const unreadInitializedRef = useRef<boolean>(false);
  const activeCallRef = useRef<ActiveCallIntent | null>(null);
  const usersByIdRef = useRef<Record<string, UserPublicProfile>>({});
  const motherWizardRef = useRef<{ step: 'idle' | 'await_name' | 'await_username'; pendingName: string }>({
    step: 'idle',
    pendingName: '',
  });

  useEffect(() => {
    chatKeysRef.current = chatKeysMap;
  }, [chatKeysMap]);

  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);

  useEffect(() => {
    usersByIdRef.current = usersById;
  }, [usersById]);

  const isAdmin = useMemo(
    () => isUserAdmin(currentUser, firebaseUser?.email),
    [currentUser, firebaseUser?.email],
  );

  // Apply Black/White theme class & user's custom non-red font color on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem('gramline_theme', isDark ? 'dark' : 'light');

    const fallback = isDark ? DEFAULT_FONT_COLOR_DARK : DEFAULT_FONT_COLOR_LIGHT;
    const candidate = currentUser?.fontColor;
    const effective =
      candidate && !isForbiddenRedColor(candidate)
        ? candidate
        : fallback;
    document.documentElement.style.setProperty('--user-font-color', effective);
  }, [isDark, currentUser?.fontColor]);

  // Startup connection check & Auth state listener
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        chatKeysRef.current = {};
        chatKeyTokenRef.current = {};
        lastSeenChatMsgMsRef.current = {};
        unreadInitializedRef.current = false;
        lastReadMarkedRef.current = '';
        setCurrentUser(null);
        setIdentityKeys(null);
        setChats([]);
        setChatKeysMap({});
        setChatPreviews({});
        setUnreadMap({});
        setActiveBots([]);
        setActiveChatId(null);
        setAuthReady(true);
        return;
      }

      try {
        setInitError(null);
        const keys = await getOrCreateLocalIdentityKeys(user.uid);
        setIdentityKeys(keys);
        const profile = await ensureUserProfile(user, keys);
        await createOrEnsureSavedChat(profile, keys);
        await ensureMotherBotChat(profile, keys);
        setCurrentUser(profile);
        setUsersById((prev) => ({ ...prev, [profile.uid]: profile }));

        const [othersRes, botsRes, videoRes] = await Promise.allSettled([
          fetchDiscoverableUsers(profile.uid),
          fetchActiveBots(),
          fetchVideosFeed(),
        ]);
        const others = othersRes.status === 'fulfilled' ? othersRes.value : [];
        const bots = botsRes.status === 'fulfilled' ? botsRes.value : [];
        const videoList = videoRes.status === 'fulfilled' ? videoRes.value : [];
        setDiscoverableUsers(others);
        setActiveBots(bots);
        setVideos(videoList);
        if (others.length > 0) {
          setUsersById((prev) => {
            const next = { ...prev };
            for (const u of others) next[u.uid] = u;
            return next;
          });
        }
      } catch (err) {
        setInitError(err instanceof Error ? err.message : 'Ошибка инициализации профиля');
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  // Real-time listener on own user profile (instant Premium & role updates)
  useEffect(() => {
    if (!authReady || !firebaseUser?.uid) return;
    const uid = firebaseUser.uid;
    const unsub = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (!snap.exists()) return;
        const prof = snap.data() as UserPublicProfile;
        setCurrentUser((prev) => ({
          ...(prev ?? prof),
          ...prof,
          fontColor: prof.fontColor || prev?.fontColor || DEFAULT_FONT_COLOR_LIGHT,
          isPremium: Boolean(prof.isPremium),
          role: prof.role || 'user',
        }));
        setUsersById((prev) => ({ ...prev, [prof.uid]: prof }));
      },
      () => {
        // Ignore transient permission checks
      },
    );
    return unsub;
  }, [authReady, firebaseUser?.uid]);

  // Online/offline presence lifecycle
  useEffect(() => {
    if (!currentUser) return;
    const uid = currentUser.uid;
    const onVisibility = () => {
      void updateUserPresence(uid, document.visibilityState === 'visible');
    };
    const onUnload = () => {
      void updateUserPresence(uid, false);
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [currentUser?.uid]);

  // Real-time chats list subscription
  useEffect(() => {
    if (!authReady || !currentUser) return;
    const uid = currentUser.uid;
    const q = query(
      collection(db, 'chats'),
      where('participantIds', 'array-contains', uid),
      limit(50),
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Chat);
        list.sort((a, b) => {
          const msA = a.lastMessageAt && typeof a.lastMessageAt.toMillis === 'function' ? a.lastMessageAt.toMillis() : 0;
          const msB = b.lastMessageAt && typeof b.lastMessageAt.toMillis === 'function' ? b.lastMessageAt.toMillis() : 0;
          return msB - msA;
        });
        setChats(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'chats');
      },
    );
    return unsub;
  }, [authReady, currentUser?.uid]);

  // Hydrate missing profiles & decrypt chat previews
  useEffect(() => {
    if (!currentUser || !identityKeys || chats.length === 0) return;
    let cancelled = false;

    const getExpectedKeyToken = (
      chat: Chat,
      usersMap: Record<string, UserPublicProfile>,
    ): string => {
      if (chat.type === 'direct' || chat.type === 'secret') {
        const peerUid = chat.participantIds.find((id) => id !== currentUser.uid) ?? currentUser.uid;
        return `${identityKeys.fingerprint}:${chat.id}:${usersMap[peerUid]?.keyFingerprint || 'none'}`;
      }
      return `${identityKeys.fingerprint}:${chat.id}`;
    };

    const hydrateChats = async () => {
      const currentUsers = usersByIdRef.current;
      const missingUids = new Set<string>();
      for (const chat of chats) {
        for (const pUid of chat.participantIds) {
          if (!currentUsers[pUid]) missingUids.add(pUid);
        }
      }

      const updatedUsers = { ...currentUsers };
      if (missingUids.size > 0) {
        const fetched = await Promise.all(
          Array.from(missingUids).map((id) => fetchUserProfile(id)),
        );
        let added = false;
        for (const prof of fetched) {
          if (prof) {
            updatedUsers[prof.uid] = prof;
            added = true;
          }
        }
        if (added && !cancelled) {
          setUsersById((prev) => ({ ...prev, ...updatedUsers }));
        }
      }

      const newlyResolvedKeys: Record<string, CryptoKey> = {};
      const nextPreviews: Record<string, string> = {};

      for (const chat of chats) {
        const expectedToken = getExpectedKeyToken(chat, updatedUsers);
        let key: CryptoKey | undefined =
          chatKeyTokenRef.current[chat.id] === expectedToken
            ? chatKeysRef.current[chat.id]
            : undefined;

        if (!key) {
          const membersForGroup = chat.id === activeChatId ? activeMembers : [];
          const resolved = await resolveChatAesKey(
            chat,
            currentUser.uid,
            identityKeys,
            membersForGroup,
            updatedUsers,
          );
          if (resolved) {
            key = resolved;
            newlyResolvedKeys[chat.id] = resolved;
            chatKeysRef.current[chat.id] = resolved;
            chatKeyTokenRef.current[chat.id] = expectedToken;
          }
        }

        if (key && chat.lastMessageCiphertext && chat.lastMessageIv) {
          try {
            nextPreviews[chat.id] = await decryptText(
              key,
              chat.lastMessageCiphertext,
              chat.lastMessageIv,
            );
          } catch {
            nextPreviews[chat.id] = '🔒 Зашифровано другим ключом';
          }
        } else {
          nextPreviews[chat.id] =
            chat.lastMessageType === 'image'
              ? 'Фотография'
              : chat.lastMessageType === 'voice'
                ? 'Голосовое сообщение'
                : chat.lastMessageType === 'sticker'
                  ? 'Стикер'
                  : 'Зашифрованный чат';
        }
      }

      if (!cancelled) {
        if (Object.keys(newlyResolvedKeys).length > 0) {
          setChatKeysMap((prev) => ({ ...prev, ...newlyResolvedKeys }));
        }
        setChatPreviews(nextPreviews);
      }
    };

    void hydrateChats();
    return () => {
      cancelled = true;
    };
  }, [chats, currentUser?.uid, identityKeys, activeChatId, activeMembers, usersById]);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) ?? null,
    [chats, activeChatId],
  );

  const activePeerUid = useMemo(() => {
    if (!activeChat || !currentUser) return null;
    if (activeChat.type !== 'direct' && activeChat.type !== 'secret') return null;
    return activeChat.participantIds.find((id) => id !== currentUser.uid) ?? null;
  }, [activeChat, currentUser?.uid]);

  // Live listener on active peer's profile (online status, Premium badge, publicKeyJwk)
  useEffect(() => {
    if (!authReady || !activePeerUid) return;
    const unsub = onSnapshot(
      doc(db, 'users', activePeerUid),
      (snap) => {
        if (!snap.exists()) return;
        const prof = snap.data() as UserPublicProfile;
        setUsersById((prev) => ({ ...prev, [prof.uid]: prof }));
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `users/${activePeerUid}`);
      },
    );
    return unsub;
  }, [authReady, activePeerUid]);

  // Active chat members listener
  useEffect(() => {
    if (!authReady || !activeChatId) {
      setActiveMembers([]);
      return;
    }
    const path = `chats/${activeChatId}/members`;
    const unsub = onSnapshot(
      collection(db, 'chats', activeChatId, 'members'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as ChatMember);
        setActiveMembers(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );
    return unsub;
  }, [authReady, activeChatId]);

  // Active chat messages listener
  useEffect(() => {
    if (!authReady || !activeChatId) {
      setRawMessages([]);
      return;
    }
    const path = `chats/${activeChatId}/messages`;
    const q = query(
      collection(db, 'chats', activeChatId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(100),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const msgs = snap.docs.map((d) => d.data() as ChatMessage);
        setRawMessages(msgs);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );
    return unsub;
  }, [authReady, activeChatId]);

  // Mark active chat read when messages update
  useEffect(() => {
    if (!activeChatId || !currentUser) return;
    const lastId = rawMessages[rawMessages.length - 1]?.id ?? 'empty';
    const token = `${activeChatId}:${lastId}`;
    if (lastReadMarkedRef.current !== token) {
      lastReadMarkedRef.current = token;
      void markChatRead(activeChatId, currentUser.uid);
      setUnreadMap((prev) => ({ ...prev, [activeChatId]: false }));
    }
  }, [activeChatId, currentUser?.uid, rawMessages]);

  // Track unread indicator on inactive chats
  useEffect(() => {
    if (!currentUser || chats.length === 0) return;
    const isInitialBatch = !unreadInitializedRef.current;
    unreadInitializedRef.current = true;
    const now = Date.now();

    setUnreadMap((prev) => {
      const next = { ...prev };
      for (const chat of chats) {
        const msgMs =
          chat.lastMessageAt && typeof chat.lastMessageAt.toMillis === 'function'
            ? chat.lastMessageAt.toMillis()
            : 0;
        if (chat.id === activeChatId) {
          next[chat.id] = false;
          if (msgMs > 0) {
            lastSeenChatMsgMsRef.current[chat.id] = Math.max(
              lastSeenChatMsgMsRef.current[chat.id] ?? 0,
              msgMs,
            );
          }
          continue;
        }

        if (
          chat.lastMessageSenderId &&
          chat.lastMessageSenderId !== currentUser.uid &&
          msgMs > 0
        ) {
          if (isInitialBatch) {
            if (now - msgMs < 300_000) {
              next[chat.id] = true;
            } else {
              lastSeenChatMsgMsRef.current[chat.id] = msgMs;
            }
          } else {
            const seenMs = lastSeenChatMsgMsRef.current[chat.id] ?? 0;
            if (msgMs > seenMs) {
              next[chat.id] = true;
            }
          }
        }
      }
      return next;
    });
  }, [chats, activeChatId, currentUser?.uid]);

  // Decrypt active chat messages whenever rawMessages or keys change
  useEffect(() => {
    if (!activeChat || !currentUser || !identityKeys) {
      setDecryptedMessages([]);
      return;
    }
    let cancelled = false;

    const runDecrypt = async () => {
      const peerUid =
        activeChat.type === 'direct' || activeChat.type === 'secret'
          ? activeChat.participantIds.find((id) => id !== currentUser.uid) ?? currentUser.uid
          : null;
      const expectedToken = peerUid
        ? `${identityKeys.fingerprint}:${activeChat.id}:${usersById[peerUid]?.keyFingerprint || 'none'}`
        : `${identityKeys.fingerprint}:${activeChat.id}`;

      let key: CryptoKey | null =
        chatKeyTokenRef.current[activeChat.id] === expectedToken
          ? chatKeysRef.current[activeChat.id] ?? null
          : null;

      if (!key) {
        const resolved = await resolveChatAesKey(
          activeChat,
          currentUser.uid,
          identityKeys,
          activeMembers,
          usersById,
        );
        if (resolved) {
          key = resolved;
          chatKeysRef.current[activeChat.id] = resolved;
          chatKeyTokenRef.current[activeChat.id] = expectedToken;
          if (!cancelled) {
            setChatKeysMap((prev) => ({ ...prev, [activeChat.id]: resolved }));
          }
        }
      }

      const out: DecryptedMessage[] = await Promise.all(
        rawMessages.map(async (m) => {
          if (!m.isEncrypted) {
            return { ...m, decryptedText: m.plaintextFallback || '' };
          }
          if (!key) {
            return {
              ...m,
              decryptedText: '🔒 Ожидание ключа шифрования...',
              decryptionError: true,
            };
          }

          let decryptedReplyText: string | undefined;
          if (m.replyToCiphertext && m.replyToIv) {
            try {
              decryptedReplyText = await decryptText(key, m.replyToCiphertext, m.replyToIv);
            } catch {
              decryptedReplyText = 'Зашифрованный ответ';
            }
          }

          try {
            const plain = await decryptText(key, m.ciphertext, m.iv);
            if (m.type === 'sticker') {
              const parsed = JSON.parse(plain) as { stickerId?: string; label?: string };
              return {
                ...m,
                decryptedText: parsed.label || 'Стикер',
                decryptedStickerId: parsed.stickerId || '',
                decryptedReplyText,
              };
            }
            if (m.type === 'image' || m.type === 'voice' || m.type === 'file') {
              const parsed = JSON.parse(plain) as { caption?: string; dataUrl?: string };
              return {
                ...m,
                decryptedText: parsed.caption || '',
                decryptedMediaDataUrl: parsed.dataUrl || '',
                decryptedReplyText,
              };
            }
            return {
              ...m,
              decryptedText: plain,
              decryptedReplyText,
            };
          } catch {
            return {
              ...m,
              decryptedText:
                '🔒 Зашифровано другим ключом устройства (импортируйте резервный ключ в настройках)',
              decryptedReplyText,
              decryptionError: true,
            };
          }
        }),
      );

      if (!cancelled) {
        setDecryptedMessages(out);
      }
    };

    void runDecrypt();
    return () => {
      cancelled = true;
    };
  }, [rawMessages, activeChat, activeMembers, usersById, identityKeys, currentUser?.uid]);

  // Compute Safety Code for active chat
  useEffect(() => {
    if (!activeChat || !identityKeys) {
      setSafetyCode(null);
      return;
    }
    const peer = activePeerUid ? usersById[activePeerUid] : null;
    const otherJwk = peer?.publicKeyJwk ?? identityKeys.publicKeyJwk;
    void computeSharedSafetyCode(identityKeys.publicKeyJwk, otherJwk).then(setSafetyCode);
  }, [activeChat, activePeerUid, usersById, identityKeys]);

  // Incoming WebRTC Calls Listener
  useEffect(() => {
    if (!authReady || !currentUser) return;
    const uid = currentUser.uid;
    const q = query(
      collection(db, 'calls'),
      where('participantIds', 'array-contains', uid),
      limit(50),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (activeCallRef.current) return;
        const now = Date.now();
        const incoming = snap.docs
          .map((d) => d.data() as CallSession)
          .find((c) => {
            if (c.calleeUid !== uid || c.status !== 'ringing') return false;
            const createdMs =
              c.createdAt && typeof c.createdAt.toMillis === 'function'
                ? c.createdAt.toMillis()
                : now;
            return now - createdMs < 90_000;
          });
        if (!incoming) return;

        const callerProf = usersByIdRef.current[incoming.callerUid];
        setActiveCall({
          mode: 'incoming',
          callType: incoming.callType,
          chatId: incoming.chatId,
          peerUid: incoming.callerUid,
          peerName: callerProf?.displayName || incoming.callerName,
          peerAvatarColor: callerProf?.avatarColor,
          peerPhotoURL: callerProf?.photoURL,
          incomingCallDoc: incoming,
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'calls');
      },
    );
    return unsub;
  }, [authReady, currentUser?.uid]);

  const refreshDirectory = useCallback(async () => {
    if (!currentUser) return;
    setLoadingUsers(true);
    setUsersError(null);
    try {
      const [latestUsers, latestBots] = await Promise.all([
        fetchDiscoverableUsers(currentUser.uid, true),
        fetchActiveBots(),
      ]);
      setDiscoverableUsers(latestUsers);
      setActiveBots(latestBots);
      setUsersById((prev) => {
        const next = { ...prev };
        for (const u of latestUsers) next[u.uid] = u;
        return next;
      });
    } catch (err) {
      setUsersError(
        err instanceof Error ? err.message : 'Не удалось загрузить список пользователей',
      );
    } finally {
      setLoadingUsers(false);
    }
  }, [currentUser?.uid]);

  const handleOpenNewChatModal = () => {
    setShowNewChatModal(true);
    void refreshDirectory();
  };

  const handleStartDirectChat = useCallback(
    async (peer: UserPublicProfile, isSecret: boolean) => {
      if (!currentUser || !identityKeys) return;
      setUsersById((prev) => ({ ...prev, [peer.uid]: peer }));
      const chatId = await findOrCreateDirectChat(currentUser, peer, identityKeys, isSecret);
      setActiveSection('chats');
      setActiveChatId(chatId);
    },
    [currentUser, identityKeys],
  );

  const handleCreateGroup = useCallback(
    async (title: string, description: string, peers: UserPublicProfile[]) => {
      if (!currentUser || !identityKeys) return;
      setUsersById((prev) => {
        const next = { ...prev };
        for (const p of peers) next[p.uid] = p;
        return next;
      });
      const chatId = await createGroupChat(currentUser, identityKeys, title, description, peers);
      setActiveSection('chats');
      setActiveChatId(chatId);
    },
    [currentUser, identityKeys],
  );

  const handleOpenCustomBot = useCallback(
    async (bot: CreatedBot) => {
      if (!currentUser || !identityKeys) return;
      const chatId = await openCustomBotChat(currentUser, identityKeys, bot);
      setActiveSection('chats');
      setActiveChatId(chatId);
    },
    [currentUser, identityKeys],
  );

  const handleBotReplyFlow = async (
    targetChat: Chat,
    aesKey: CryptoKey,
    userText: string,
  ) => {
    if (!currentUser || !identityKeys) return;
    const trimmed = userText.trim();
    const cmd = trimmed.split(/\s+/)[0].toLowerCase();

    const sendBotMsg = async (botName: string, replyText: string) => {
      await sendEncryptedMessage({
        chat: targetChat,
        aesKey,
        sender: currentUser,
        myFingerprint: identityKeys.fingerprint,
        type: 'text',
        plaintext: replyText,
        previewText: replyText,
        isFromBot: true,
        senderDisplayNameOverride: botName,
      });
    };

    if (targetChat.id.startsWith('bot_mother_')) {
      if (cmd === '/cancel') {
        motherWizardRef.current = { step: 'idle', pendingName: '' };
        await sendBotMsg('@Mother', 'Создание бота отменено.');
        return;
      }

      if (cmd === '/start' || cmd === '/help') {
        motherWizardRef.current = { step: 'idle', pendingName: '' };
        await sendBotMsg(
          '@Mother',
          'Я @Mother — BotFather для Gramline.\n\n' +
            'Доступные команды:\n' +
            '• /newbot — создать нового бота\n' +
            '• /mybots — мои боты и токены\n' +
            '• /cancel — отменить текущий шаг\n\n' +
            'Также можно открыть визуальный «Конструктор» в шапке этого чата.',
        );
        return;
      }

      if (cmd === '/mybots') {
        motherWizardRef.current = { step: 'idle', pendingName: '' };
        const myBots = await fetchMyBots(currentUser.uid);
        if (myBots.length === 0) {
          await sendBotMsg(
            '@Mother',
            'У вас пока нет созданных ботов. Отправьте /newbot чтобы создать первого!',
          );
        } else {
          const lines = myBots.map(
            (b, i) => `${i + 1}. ${b.name} (@${b.username})\n   Токен: ${b.token}`,
          );
          await sendBotMsg('@Mother', `Ваши боты (${myBots.length}):\n\n${lines.join('\n\n')}`);
        }
        return;
      }

      if (cmd === '/newbot') {
        const rest = trimmed.slice('/newbot'.length).trim();
        const oneLineMatch = rest.match(/^(.+?)\s+@?([a-zA-Z0-9_]{3,32})$/);
        if (oneLineMatch) {
          const botName = oneLineMatch[1].trim();
          const botUsername = oneLineMatch[2].trim();
          try {
            const created = await createBotInRegistry(currentUser.uid, {
              name: botName,
              username: botUsername,
              description: 'Создан через @Mother',
            });
            const latestBots = await fetchActiveBots();
            setActiveBots(latestBots);
            motherWizardRef.current = { step: 'idle', pendingName: '' };
            await sendBotMsg(
              '@Mother',
              `Готово! Бот «${created.name}» создан.\nUsername: @${created.username}\nAPI-токен: ${created.token}\n\nНайдите @${created.username} в поиске или откройте через Конструктор!`,
            );
          } catch (err) {
            await sendBotMsg(
              '@Mother',
              err instanceof Error
                ? `Не удалось создать бота: ${err.message}`
                : 'Не удалось создать бота. Проверьте имя и @username.',
            );
          }
          return;
        }

        motherWizardRef.current = { step: 'await_name', pendingName: '' };
        await sendBotMsg(
          '@Mother',
          'Отлично! Создаём нового бота.\nКак его назвать? Напишите имя (например: Crypto Helper).',
        );
        return;
      }

      if (motherWizardRef.current.step === 'await_name') {
        motherWizardRef.current = {
          step: 'await_username',
          pendingName: trimmed.slice(0, 64),
        };
        await sendBotMsg(
          '@Mother',
          `Имя выбрано: ${trimmed.slice(0, 64)}.\nТеперь укажите username на латинице с окончанием _bot (например: helper_bot).`,
        );
        return;
      }

      if (motherWizardRef.current.step === 'await_username') {
        try {
          const created = await createBotInRegistry(currentUser.uid, {
            name: motherWizardRef.current.pendingName,
            username: trimmed,
            description: 'Создан в диалоге с @Mother',
          });
          const latestBots = await fetchActiveBots();
          setActiveBots(latestBots);
          motherWizardRef.current = { step: 'idle', pendingName: '' };
          await sendBotMsg(
            '@Mother',
            `Бот «${created.name}» успешно создан!\n\n` +
              `Ссылка: @${created.username}\n` +
              `Токен: ${created.token}\n\n` +
              'Откройте «Конструктор» сверху, чтобы настроить приветствие или перевыпустить токен.',
          );
        } catch (err) {
          await sendBotMsg(
            '@Mother',
            err instanceof Error
              ? `${err.message}. Попробуйте другой username или отправьте /cancel.`
              : 'Неверный формат username. Попробуйте ещё раз.',
          );
        }
        return;
      }

      await sendBotMsg(
        '@Mother',
        'Неизвестная команда. Используйте /newbot, /mybots или /help.',
      );
      return;
    }

    // Custom created bot auto-responder
    const match = /^bot_([^_]+_[^_]+)_/.exec(targetChat.id);
    const extractedBotId = match ? match[1] : '';
    let bot = activeBots.find((b) => b.id === extractedBotId);
    if (!bot) {
      const refreshed = await fetchActiveBots();
      setActiveBots(refreshed);
      bot = refreshed.find((b) => b.id === extractedBotId);
    }

    const botLabel = bot ? `@${bot.username}` : targetChat.title || 'Bot';
    if (cmd === '/start') {
      await sendBotMsg(botLabel, bot?.greeting || `Привет! Я бот ${targetChat.title}.`);
    } else if (cmd === '/help') {
      const cmds = bot?.commands
        ? Object.entries(bot.commands)
            .map(([k, v]) => `${k} — ${v}`)
            .join('\n')
        : '/start — запуск\n/info — о боте';
      await sendBotMsg(botLabel, `Команды бота ${botLabel}:\n${cmds}`);
    } else if (cmd === '/info') {
      await sendBotMsg(
        botLabel,
        `${bot?.name || targetChat.title} (${botLabel})\n${bot?.description || 'Бот платформы Gramline (Matrix Studio)'}`,
      );
    } else {
      await sendBotMsg(
        botLabel,
        `Получил сообщение: «${trimmed}».\nИспользуйте /start, /help или /info.`,
      );
    }
  };

  const activeAesKey = activeChat ? chatKeysMap[activeChat.id] ?? null : null;
  const activePeer = activePeerUid ? usersById[activePeerUid] ?? null : null;

  const handleStartCall = (callType: CallType) => {
    if (!activeChat || !activePeer || !currentUser) return;
    setActiveCall({
      mode: 'outgoing',
      callType,
      chatId: activeChat.id,
      peerUid: activePeer.uid,
      peerName: activePeer.displayName,
      peerAvatarColor: activePeer.avatarColor,
      peerPhotoURL: activePeer.photoURL,
    });
  };

  const handleCallFinished = (summaryText: string, chatId: string) => {
    setActiveCall(null);
    const targetChat = chats.find((c) => c.id === chatId);
    if (targetChat && currentUser && identityKeys) {
      const key = chatKeysMap[chatId] ?? null;
      void logCallSystemMessage(
        targetChat,
        key,
        currentUser,
        identityKeys.fingerprint,
        summaryText,
      );
    }
  };

  const refreshVideos = useCallback(async () => {
    setVideosLoading(true);
    try {
      const list = await fetchVideosFeed();
      setVideos(list);
    } finally {
      setVideosLoading(false);
    }
  }, []);

  const handleToggleVideoLike = useCallback(
    async (video: VideoPost) => {
      if (!currentUser) return;
      await toggleVideoLike(video, currentUser.uid);
      await refreshVideos();
    },
    [currentUser?.uid, refreshVideos],
  );

  const handleReportVideo = useCallback(
    async (video: VideoPost) => {
      if (!currentUser) return;
      await reportVideoPost(video, currentUser.uid, 'Жалоба на нарушение правил (18+ / спам)');
      await refreshVideos();
    },
    [currentUser?.uid, refreshVideos],
  );

  const handleDeleteVideo = useCallback(async (videoId: string) => {
    await deleteVideoPost(videoId);
    setVideos((prev) => prev.filter((v) => v.id !== videoId));
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-white dark:bg-black text-zinc-600 dark:text-zinc-300 gap-4">
        <SuperNovaLogo size="lg" />
        <SuperNovaTitle size="lg" />
      </div>
    );
  }

  if (!firebaseUser || !currentUser || !identityKeys) {
    if (initError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-white dark:bg-black p-6">
          <div className="max-w-md w-full bg-white dark:bg-[#0D0D0D] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 text-center space-y-4">
            <p className="text-sm custom-font-color">{initError}</p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-xl bg-[#7C3AED] text-white text-sm font-medium cursor-pointer"
              >
                Повторить
              </button>
              <button
                type="button"
                onClick={() => void signOut(auth)}
                className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 custom-font-color text-sm font-medium cursor-pointer"
              >
                Выйти
              </button>
            </div>
          </div>
        </div>
      );
    }
    return <AuthScreen isDark={isDark} onToggleTheme={() => setIsDark((d) => !d)} />;
  }

  const showMainOnMobile = Boolean(activeChatId) || activeSection === 'videos';

  return (
    <div className="h-[100dvh] w-full flex overflow-hidden bg-white dark:bg-black text-black dark:text-white">
      {/* Left Sidebar */}
      <div className={`${showMainOnMobile ? 'hidden md:flex' : 'flex'} w-full md:w-auto h-full`}>
        <Sidebar
          currentUser={currentUser}
          isAdmin={isAdmin}
          activeSection={activeSection}
          onChangeSection={(section) => setActiveSection(section)}
          chats={chats}
          stories={videos}
          chatPreviews={chatPreviews}
          unreadMap={unreadMap}
          usersById={usersById}
          discoverableUsers={discoverableUsers}
          activeBots={activeBots}
          activeChatId={activeChatId}
          isDark={isDark}
          onSelectChat={(id) => {
            const target = chats.find((c) => c.id === id);
            const msgMs =
              target?.lastMessageAt && typeof target.lastMessageAt.toMillis === 'function'
                ? target.lastMessageAt.toMillis()
                : 0;
            if (msgMs > 0) {
              lastSeenChatMsgMsRef.current[id] = Math.max(
                lastSeenChatMsgMsRef.current[id] ?? 0,
                msgMs,
              );
            }
            setActiveSection('chats');
            setActiveChatId(id);
            setUnreadMap((prev) => ({ ...prev, [id]: false }));
          }}
          onOpenNewChat={handleOpenNewChatModal}
          onOpenProfile={() => setShowProfileModal(true)}
          onOpenUsernamePicker={() => setShowUsernameModal(true)}
          onOpenAdminPanel={() => setShowAdminPanel(true)}
          onOpenMotherModal={() => setShowMotherModal(true)}
          onOpenAddStory={() => setShowAddStory(true)}
          onOpenStoryViewer={(idx) => setStoryViewerIndex(idx)}
          onToggleTheme={() => setIsDark((d) => !d)}
          onStartDirectChat={handleStartDirectChat}
          onOpenCustomBot={handleOpenCustomBot}
          onRefreshDirectory={refreshDirectory}
        />
      </div>

      {/* Main Viewport: Videos or Active Chat */}
      <main className={`${showMainOnMobile ? 'flex' : 'hidden md:flex'} flex-1 h-full min-w-0`}>
        {activeSection === 'videos' ? (
          <VideosView
            currentUser={currentUser}
            isAdmin={isAdmin}
            videos={videos}
            loading={videosLoading}
            onRefresh={refreshVideos}
            onOpenAddStory={() => setShowAddStory(true)}
            onOpenStoryViewer={(idx) => setStoryViewerIndex(idx)}
            onToggleLike={handleToggleVideoLike}
            onReport={handleReportVideo}
            onDelete={handleDeleteVideo}
            onBackToChats={() => setActiveSection('chats')}
          />
        ) : activeChat ? (
          <>
            <ChatView
              chat={activeChat}
              currentUser={currentUser}
              peerUser={activePeer}
              members={activeMembers}
              messages={decryptedMessages}
              hasEncryptionKey={Boolean(activeAesKey)}
              isDark={isDark}
              onBack={() => {
                setActiveChatId(null);
                setShowInfoDrawer(false);
              }}
              onSendText={async (text, replyTo) => {
                if (!activeAesKey) return;
                await sendEncryptedMessage({
                  chat: activeChat,
                  aesKey: activeAesKey,
                  sender: currentUser,
                  myFingerprint: identityKeys.fingerprint,
                  type: 'text',
                  plaintext: text,
                  previewText: text,
                  replyTo: replyTo
                    ? {
                        id: replyTo.id,
                        senderName: replyTo.senderName,
                        previewText: replyTo.decryptedText || replyTo.type,
                      }
                    : undefined,
                });
                if (activeChat.type === 'bot') {
                  await handleBotReplyFlow(activeChat, activeAesKey, text);
                }
              }}
              onSendSticker={async (stickerId, label) => {
                if (!activeAesKey) return;
                const payload = JSON.stringify({ stickerId, label });
                await sendEncryptedMessage({
                  chat: activeChat,
                  aesKey: activeAesKey,
                  sender: currentUser,
                  myFingerprint: identityKeys.fingerprint,
                  type: 'sticker',
                  plaintext: payload,
                  previewText: `Стикер: ${label}`,
                });
              }}
              onEditText={async (messageId, text) => {
                if (!activeAesKey) return;
                await editEncryptedMessage(activeChat.id, messageId, activeAesKey, text);
              }}
              onDeleteMessage={async (messageId) => {
                await softDeleteMessage(activeChat.id, messageId);
              }}
              onSendMedia={async (media) => {
                if (!activeAesKey) return;
                const payload = JSON.stringify({
                  caption: media.caption,
                  dataUrl: media.dataUrl,
                });
                const previewLabel =
                  media.type === 'image'
                    ? media.caption
                      ? `Фото: ${media.caption}`
                      : 'Фотография'
                    : media.type === 'voice'
                      ? `Голосовое сообщение (${media.durationSec} с)`
                      : `Файл: ${media.fileName}`;
                await sendEncryptedMessage({
                  chat: activeChat,
                  aesKey: activeAesKey,
                  sender: currentUser,
                  myFingerprint: identityKeys.fingerprint,
                  type: media.type,
                  plaintext: payload,
                  previewText: previewLabel,
                  mediaMeta: {
                    mimeType: media.mimeType,
                    fileName: media.fileName,
                    fileSize: media.fileSize,
                    durationSec: media.durationSec,
                  },
                });
              }}
              onToggleReaction={async (message, emoji) => {
                await toggleMessageReaction(activeChat.id, message, currentUser.uid, emoji);
              }}
              onTypingChange={(isTyping) => {
                void updateTypingIndicator(activeChat.id, currentUser.uid, isTyping);
              }}
              onStartCall={handleStartCall}
              onToggleInfoDrawer={() => setShowInfoDrawer((v) => !v)}
              onOpenEncryptionModal={(msg) => setInspectorMsg(msg ?? null)}
              onOpenMotherModal={() => setShowMotherModal(true)}
            />

            {showInfoDrawer && (
              <ChatInfoDrawer
                chat={activeChat}
                currentUser={currentUser}
                peerUser={activePeer}
                members={activeMembers}
                messages={decryptedMessages}
                safetyCode={safetyCode}
                onClose={() => setShowInfoDrawer(false)}
                onStartCall={handleStartCall}
                onUpdateTtl={async (sec) => {
                  await updateChatTtl(activeChat.id, sec);
                }}
                onOpenEncryptionModal={() => setInspectorMsg(null)}
              />
            )}
          </>
        ) : (
          <div
            className={`flex-1 flex flex-col items-center justify-center p-6 text-center ${
              isDark ? 'chat-wallpaper-dark' : 'chat-wallpaper-light'
            }`}
          >
            <div className="max-w-sm bg-white/90 dark:bg-[#0D0D0D]/90 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#7C3AED]/12 text-[#7C3AED] dark:text-[#A78BFA] flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <h2 className="text-base font-semibold custom-font-color">
                Выберите чат для общения
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Сквозное шифрование, звонки, стикеры, @Mother и раздел «Видосы».
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleOpenNewChatModal}
                  className="px-4 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  Новый чат
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const existing = chats.find((c) => c.id === `bot_mother_${currentUser.uid}`);
                    const motherId = existing
                      ? existing.id
                      : await ensureMotherBotChat(currentUser, identityKeys);
                    setActiveChatId(motherId);
                  }}
                  className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 custom-font-color text-xs font-medium cursor-pointer transition-colors"
                >
                  @Mother
                </button>
              </div>
              <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-400">
                Matrix Studio
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Modals */}
      {showNewChatModal && (
        <NewChatModal
          currentUserUid={currentUser.uid}
          discoverableUsers={discoverableUsers}
          loadingUsers={loadingUsers}
          usersError={usersError}
          onRetryUsers={() => void refreshDirectory()}
          onClose={() => setShowNewChatModal(false)}
          onCreateDirect={handleStartDirectChat}
          onCreateGroup={handleCreateGroup}
        />
      )}

      {showProfileModal && (
        <ProfileSettingsModal
          currentUser={currentUser}
          isAdmin={isAdmin}
          identityKeys={identityKeys}
          isDark={isDark}
          onToggleTheme={() => setIsDark((d) => !d)}
          onOpenAdminPanel={() => setShowAdminPanel(true)}
          onSaveProfile={async (data) => {
            await updateUserProfile(currentUser.uid, data);
            const refreshed = await fetchUserProfile(currentUser.uid);
            if (refreshed) {
              setCurrentUser(refreshed);
              setUsersById((prev) => ({ ...prev, [refreshed.uid]: refreshed }));
            }
          }}
          onKeysImported={async (keys) => {
            await updateUserProfile(currentUser.uid, {
              displayName: currentUser.displayName,
              username: currentUser.username,
              bio: currentUser.bio,
              fontColor: currentUser.fontColor,
              discoverable: currentUser.discoverable,
              publicKeyJwk: keys.publicKeyJwk,
              keyFingerprint: keys.fingerprint,
            });
            chatKeysRef.current = {};
            chatKeyTokenRef.current = {};
            setChatKeysMap({});
            setIdentityKeys(keys);
            const refreshed = await fetchUserProfile(currentUser.uid);
            if (refreshed) {
              setCurrentUser(refreshed);
              setUsersById((prev) => ({ ...prev, [refreshed.uid]: refreshed }));
            }
          }}
          onSignOut={async () => {
            await updateUserPresence(currentUser.uid, false);
            await signOut(auth);
            setShowProfileModal(false);
          }}
          onClose={() => setShowProfileModal(false)}
        />
      )}

      {showUsernameModal && (
        <UsernameModal
          currentUser={currentUser}
          onSaveUsername={async (nextUsername) => {
            await updateUserUsername(currentUser.uid, nextUsername);
            const refreshed = await fetchUserProfile(currentUser.uid);
            if (refreshed) {
              setCurrentUser(refreshed);
              setUsersById((prev) => ({ ...prev, [refreshed.uid]: refreshed }));
            }
          }}
          onClose={() => setShowUsernameModal(false)}
        />
      )}

      {showAdminPanel && isAdmin && (
        <AdminPanelModal
          currentUser={currentUser}
          onClose={() => setShowAdminPanel(false)}
          onCurrentUserUpdated={async () => {
            const refreshed = await fetchUserProfile(currentUser.uid);
            if (refreshed) setCurrentUser(refreshed);
          }}
        />
      )}

      {showMotherModal && (
        <MotherBotModal
          ownerUid={currentUser.uid}
          onClose={() => {
            setShowMotherModal(false);
            void fetchActiveBots().then(setActiveBots);
          }}
          onOpenBotChat={async (bot) => {
            await handleOpenCustomBot(bot);
            const latest = await fetchActiveBots();
            setActiveBots(latest);
          }}
        />
      )}

      {showAddStory && (
        <AddStoryModal
          currentUser={currentUser}
          onClose={() => setShowAddStory(false)}
          onPublished={refreshVideos}
        />
      )}

      {storyViewerIndex !== null && (
        <StoryViewerModal
          stories={videos}
          initialIndex={storyViewerIndex}
          currentUser={currentUser}
          isAdmin={isAdmin}
          onClose={() => setStoryViewerIndex(null)}
          onToggleLike={handleToggleVideoLike}
          onReport={handleReportVideo}
          onDelete={handleDeleteVideo}
        />
      )}

      {inspectorMsg !== undefined && activeChat && (
        <EncryptionInspectorModal
          chat={activeChat}
          safetyCode={safetyCode}
          inspectedMessage={inspectorMsg}
          recentMessages={decryptedMessages}
          onSelectMessage={(m) => setInspectorMsg(m)}
          onClose={() => setInspectorMsg(undefined)}
        />
      )}

      {activeCall && (
        <CallOverlay
          intent={activeCall}
          myUid={currentUser.uid}
          myName={currentUser.displayName}
          onCallFinished={handleCallFinished}
        />
      )}
    </div>
  );
}
