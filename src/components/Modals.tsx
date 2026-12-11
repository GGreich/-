import { useEffect, useState } from 'react';
import {
  AtSign,
  Check,
  Copy,
  Download,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  MessageSquarePlus,
  Moon,
  Palette,
  Search,
  Shield,
  ShieldCheck,
  Star,
  Sun,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { Chat, DecryptedMessage, UserPublicProfile } from '../types/messenger';
import { Avatar } from './Avatar';
import { PremiumBadge } from './PremiumBadge';
import { ALLOWED_FONT_SWATCHES, isForbiddenRedColor } from '../lib/colors';
import {
  checkUsernameAvailability,
  searchUsersByUsername,
  validateUsernameInput,
} from '../lib/messengerService';
import {
  exportIdentityBackup,
  importIdentityBackup,
  type StoredIdentityKeys,
} from '../lib/crypto';

/* ============================================================================
 * New Chat / Secret Chat / Group Modal
 * ========================================================================= */
interface NewChatModalProps {
  currentUserUid: string;
  discoverableUsers: UserPublicProfile[];
  loadingUsers?: boolean;
  usersError?: string | null;
  onRetryUsers?: () => void;
  onClose: () => void;
  onCreateDirect: (peer: UserPublicProfile, isSecret: boolean) => Promise<void>;
  onCreateGroup: (title: string, description: string, peers: UserPublicProfile[]) => Promise<void>;
}

export function NewChatModal({
  currentUserUid,
  discoverableUsers,
  loadingUsers = false,
  usersError = null,
  onRetryUsers,
  onClose,
  onCreateDirect,
  onCreateGroup,
}: NewChatModalProps) {
  const [mode, setMode] = useState<'direct' | 'secret' | 'group'>('direct');
  const [search, setSearch] = useState('');
  const [groupTitle, setGroupTitle] = useState('');
  const [groupDesc, setGroupDesc] = useState('');
  const [selectedPeers, setSelectedPeers] = useState<UserPublicProfile[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remoteUsers, setRemoteUsers] = useState<UserPublicProfile[]>([]);
  const [searchingDb, setSearchingDb] = useState(false);
  const [searchDbError, setSearchDbError] = useState<string | null>(null);

  const normalized = search.trim().toLowerCase().replace(/^@+/, '');

  useEffect(() => {
    if (!normalized) {
      setRemoteUsers([]);
      setSearchingDb(false);
      setSearchDbError(null);
      return;
    }

    let cancelled = false;
    setSearchingDb(true);
    setSearchDbError(null);
    const timer = window.setTimeout(() => {
      void searchUsersByUsername(search, currentUserUid)
        .then((found) => {
          if (!cancelled) setRemoteUsers(found);
        })
        .catch((err) => {
          if (!cancelled) {
            setSearchDbError(err instanceof Error ? err.message : 'Ошибка поиска в Firebase');
          }
        })
        .finally(() => {
          if (!cancelled) setSearchingDb(false);
        });
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [search, normalized, currentUserUid]);

  const filteredUsers = (() => {
    const byUid = new Map<string, UserPublicProfile>();
    if (normalized) {
      for (const u of remoteUsers) {
        if (mode === 'group' && u.uid === currentUserUid) continue;
        byUid.set(u.uid, u);
      }
    }
    for (const u of discoverableUsers) {
      if (mode === 'group' && u.uid === currentUserUid) continue;
      if (!normalized) {
        byUid.set(u.uid, u);
        continue;
      }
      const name = (u.displayName || '').toLowerCase();
      const uname = (u.usernameLower || u.username || '').toLowerCase();
      const uidLower = (u.uid || '').toLowerCase();
      if (
        (name.includes(normalized) ||
          uname.includes(normalized) ||
          (normalized.length >= 6 && uidLower === normalized)) &&
        !byUid.has(u.uid)
      ) {
        byUid.set(u.uid, u);
      }
    }
    return Array.from(byUid.values());
  })();

  const togglePeer = (user: UserPublicProfile) => {
    setSelectedPeers((prev) =>
      prev.some((p) => p.uid === user.uid)
        ? prev.filter((p) => p.uid !== user.uid)
        : [...prev, user].slice(0, 24),
    );
  };

  const handleGroupSubmit = async () => {
    if (!groupTitle.trim()) {
      setError('Введите название группы');
      return;
    }
    if (selectedPeers.length === 0) {
      setError('Выберите хотя бы одного участника');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onCreateGroup(groupTitle, groupDesc, selectedPeers);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка создания группы');
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#0D0D0D] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <h3 className="text-base font-semibold custom-font-color">Новый чат</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="p-1.5 rounded-xl text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 pb-2 space-y-3">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setMode('direct')}
              className={`py-2 px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                mode === 'direct'
                  ? 'bg-white dark:bg-black custom-font-color shadow-xs'
                  : 'text-zinc-500'
              }`}
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              Личный
            </button>
            <button
              type="button"
              onClick={() => setMode('secret')}
              className={`py-2 px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                mode === 'secret'
                  ? 'bg-white dark:bg-black text-emerald-500 shadow-xs'
                  : 'text-zinc-500'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              Секретный
            </button>
            <button
              type="button"
              onClick={() => setMode('group')}
              className={`py-2 px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                mode === 'group'
                  ? 'bg-white dark:bg-black custom-font-color shadow-xs'
                  : 'text-zinc-500'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Группа
            </button>
          </div>

          {mode === 'secret' && (
            <p className="text-xs text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 rounded-xl px-3 py-2">
              Секретный чат использует отдельную сессию шифрования и таймер автоудаления сообщений.
            </p>
          )}

          {mode === 'group' && (
            <div className="space-y-2">
              <input
                type="text"
                value={groupTitle}
                onChange={(e) => setGroupTitle(e.target.value)}
                placeholder="Название группы"
                maxLength={100}
                className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm custom-font-color placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/50"
              />
              <input
                type="text"
                value={groupDesc}
                onChange={(e) => setGroupDesc(e.target.value)}
                placeholder="Описание (необязательно)"
                maxLength={300}
                className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm custom-font-color placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/50"
              />
            </div>
          )}

          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Найти пользователя по имени или @username"
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm custom-font-color placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/50"
            />
          </div>

          {error && (
            <div className="p-2.5 rounded-xl bg-zinc-900 text-white border border-violet-500/40 text-xs">
              {error}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto thin-scrollbar px-2 pb-3">
          {(usersError || searchDbError) && (
            <div className="mx-2 mb-2 p-2.5 rounded-xl bg-zinc-900 text-white border border-violet-500/40 text-xs flex items-center justify-between gap-2">
              <span className="truncate">{searchDbError || usersError}</span>
              {onRetryUsers && (
                <button
                  type="button"
                  onClick={onRetryUsers}
                  className="px-2 py-1 rounded-lg bg-[#7C3AED] text-white text-[11px] font-medium shrink-0 cursor-pointer"
                >
                  Повторить
                </button>
              )}
            </div>
          )}
          {searchingDb && (
            <div className="px-3 py-1.5 flex items-center gap-1.5 text-[11px] text-[#7C3AED] dark:text-[#A78BFA]">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>Поиск по @username в Firebase...</span>
            </div>
          )}
          {(loadingUsers || searchingDb) && filteredUsers.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-zinc-500">
              Загрузка пользователей...
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-3 text-xs text-zinc-500">
              <p>
                {normalized
                  ? 'По вашему запросу пользователи в базе Firebase не найдены.'
                  : 'Другие пользователи пока не найдены.'}
              </p>
              {normalized && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchingDb(true);
                    setSearchDbError(null);
                    void searchUsersByUsername(search, currentUserUid, true)
                      .then((found) => setRemoteUsers(found))
                      .catch((err) =>
                        setSearchDbError(
                          err instanceof Error ? err.message : 'Ошибка поиска в Firebase',
                        ),
                      )
                      .finally(() => setSearchingDb(false));
                  }}
                  className="inline-flex items-center justify-center px-3.5 py-2 min-h-[44px] rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 custom-font-color text-xs font-medium cursor-pointer"
                >
                  Обновить из Firebase
                </button>
              )}
            </div>
          ) : (
            filteredUsers.map((user) => {
              const isSelected = selectedPeers.some((p) => p.uid === user.uid);
              return (
                <button
                  key={user.uid}
                  type="button"
                  disabled={submitting}
                  onClick={async () => {
                    if (mode === 'group') {
                      togglePeer(user);
                      return;
                    }
                    setSubmitting(true);
                    setError(null);
                    try {
                      await onCreateDirect(user, mode === 'secret');
                      onClose();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Ошибка создания чата');
                      setSubmitting(false);
                    }
                  }}
                  className="w-full px-3 py-2.5 min-h-[52px] rounded-xl flex items-center justify-between gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      name={user.displayName}
                      color={user.avatarColor}
                      photoURL={user.photoURL}
                      size="sm"
                      isOnline={user.isOnline}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="text-sm font-medium custom-font-color truncate">
                          {user.displayName}
                        </span>
                        {user.isPremium && <PremiumBadge size="sm" />}
                      </div>
                      <div className="text-xs text-zinc-400 truncate">@{user.username}</div>
                    </div>
                  </div>
                  {mode === 'group' ? (
                    <div
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-[#7C3AED] border-[#7C3AED] text-white'
                          : 'border-zinc-300 dark:border-zinc-600'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5" />}
                    </div>
                  ) : (
                    <span className="text-xs font-medium text-[#7C3AED] dark:text-[#A78BFA] shrink-0">
                      Написать
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        {mode === 'group' && (
          <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
            <span className="text-xs text-zinc-500 tabular-nums">
              Выбрано: {selectedPeers.length}
            </span>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleGroupSubmit()}
              className="px-4 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
            >
              {submitting ? 'Создание...' : 'Создать группу'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * Profile, Font Color (No Red!), Premium & Key Backup Modal
 * ========================================================================= */
interface ProfileSettingsModalProps {
  currentUser: UserPublicProfile;
  isAdmin: boolean;
  identityKeys: StoredIdentityKeys;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenAdminPanel: () => void;
  onSaveProfile: (data: {
    displayName: string;
    username: string;
    bio: string;
    fontColor: string;
    discoverable: boolean;
  }) => Promise<void>;
  onKeysImported: (keys: StoredIdentityKeys) => Promise<void>;
  onSignOut: () => Promise<void>;
  onClose: () => void;
}

export function ProfileSettingsModal({
  currentUser,
  isAdmin,
  identityKeys,
  isDark,
  onToggleTheme,
  onOpenAdminPanel,
  onSaveProfile,
  onKeysImported,
  onSignOut,
  onClose,
}: ProfileSettingsModalProps) {
  const [displayName, setDisplayName] = useState(currentUser.displayName);
  const [username, setUsername] = useState(currentUser.username);
  const [bio, setBio] = useState(currentUser.bio);
  const [fontColor, setFontColor] = useState(currentUser.fontColor || '#8B5CF6');
  const [discoverable, setDiscoverable] = useState(currentUser.discoverable);
  const [saving, setSaving] = useState(false);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [importInput, setImportInput] = useState('');
  const [copiedBackup, setCopiedBackup] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<{
    state: 'idle' | 'checking' | 'available' | 'taken' | 'invalid';
    message?: string;
  }>({ state: 'idle' });

  const backupString = exportIdentityBackup(identityKeys);

  useEffect(() => {
    const parsed = validateUsernameInput(username);
    if (!parsed.valid) {
      setUsernameStatus({ state: 'invalid', message: parsed.error });
      return;
    }
    if (parsed.lower === (currentUser.usernameLower || currentUser.username).toLowerCase()) {
      setUsernameStatus({ state: 'idle' });
      return;
    }
    let cancelled = false;
    setUsernameStatus({ state: 'checking', message: 'Проверка в Firebase...' });
    const timer = window.setTimeout(() => {
      void checkUsernameAvailability(parsed.clean, currentUser.uid)
        .then((res) => {
          if (cancelled) return;
          if (!res.valid) {
            setUsernameStatus({ state: 'invalid', message: res.reason });
          } else if (res.available) {
            setUsernameStatus({ state: 'available', message: `@${res.clean} свободен` });
          } else {
            setUsernameStatus({ state: 'taken', message: res.reason });
          }
        })
        .catch(() => {
          if (!cancelled) setUsernameStatus({ state: 'idle' });
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username, currentUser.uid, currentUser.username, currentUser.usernameLower]);

  const handleSelectFontColor = (hex: string) => {
    setError(null);
    if (isForbiddenRedColor(hex)) {
      setError('Красный цвет шрифта запрещён! Выберите любой другой оттенок.');
      return;
    }
    setFontColor(hex.toUpperCase());
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setSavedNote(null);
    try {
      await onSaveProfile({ displayName, username, bio, fontColor, discoverable });
      setSavedNote('Профиль и цвет шрифта сохранены');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyBackup = async () => {
    try {
      await navigator.clipboard.writeText(backupString);
      setCopiedBackup(true);
      setTimeout(() => setCopiedBackup(false), 2000);
    } catch {
      setError('Не удалось скопировать резервный ключ. Используйте кнопку «Скачать».');
    }
  };

  const handleImport = async () => {
    setError(null);
    setSavedNote(null);
    try {
      const imported = await importIdentityBackup(currentUser.uid, importInput);
      await onKeysImported(imported);
      setImportInput('');
      setSavedNote('Ключ шифрования восстановлен');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Неверный формат ключа');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white dark:bg-[#0D0D0D] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <h3 className="text-base font-semibold custom-font-color">Профиль и настройки</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="p-1.5 rounded-xl text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto thin-scrollbar p-5 space-y-6">
          <div className="flex items-center gap-4">
            <Avatar
              name={displayName || currentUser.displayName}
              color={currentUser.avatarColor}
              photoURL={currentUser.photoURL}
              size="xl"
              isOnline={true}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-base font-semibold custom-font-color truncate">
                  {currentUser.displayName}
                </span>
                {currentUser.isPremium && <PremiumBadge size="md" />}
              </div>
              <div className="text-xs text-[#7C3AED] dark:text-[#A78BFA]">
                @{currentUser.username}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-2">
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-xs font-medium cursor-pointer"
                >
                  {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  {isDark ? 'Дневная (белая)' : 'Ночная (чёрная)'}
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAdminPanel();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7C3AED] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    Админ-панель
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Telegram / Gramline Premium Status */}
          <div className="p-3.5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-black flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                <Star className={`w-4 h-4 ${currentUser.isPremium ? 'fill-current' : ''}`} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold custom-font-color">
                  {currentUser.isPremium ? 'Gramline Premium активен' : 'Gramline Premium'}
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {currentUser.isPremium
                    ? 'Доступны эксклюзивные стикеры и золотой шрифт'
                    : 'Выдаётся только администратором приложения'}
                </div>
              </div>
            </div>
          </div>

          {/* Font Color Customizer (No Red Allowed) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold custom-font-color">
                <Palette className="w-4 h-4 text-[#7C3AED]" />
                <span>Цвет шрифта (любой, кроме красного)</span>
              </div>
              <span className="font-mono text-xs" style={{ color: fontColor }}>
                {fontColor}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {ALLOWED_FONT_SWATCHES.map((sw) => {
                const locked = sw.premiumOnly && !currentUser.isPremium;
                const active = fontColor.toLowerCase() === sw.hex.toLowerCase();
                return (
                  <button
                    key={sw.hex}
                    type="button"
                    disabled={locked}
                    title={locked ? `${sw.name} (только Premium)` : sw.name}
                    onClick={() => handleSelectFontColor(sw.hex)}
                    style={{ backgroundColor: sw.hex }}
                    className={`w-7 h-7 rounded-full border border-zinc-300 dark:border-zinc-700 flex items-center justify-center cursor-pointer disabled:opacity-35 ${
                      active ? 'ring-2 ring-[#7C3AED] ring-offset-2 dark:ring-offset-black' : ''
                    }`}
                  >
                    {locked && <Lock className="w-3 h-3 text-black" />}
                  </button>
                );
              })}

              <label
                title="Выбрать произвольный цвет (кроме красного)"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-xs cursor-pointer"
              >
                <span>Свой:</span>
                <input
                  type="color"
                  value={fontColor}
                  onChange={(e) => handleSelectFontColor(e.target.value)}
                  className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                />
              </label>
            </div>
          </div>

          {/* Profile Fields */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-zinc-500 mb-1">Имя</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={80}
                className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm custom-font-color focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/50"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-500 mb-1">
                Имя пользователя (латиница, цифры, _)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-zinc-400">
                  @
                </span>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.replace(/^@+/, ''))}
                  maxLength={32}
                  className="w-full h-10 pl-7 pr-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm custom-font-color focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/50"
                />
              </div>
              {usernameStatus.state !== 'idle' && usernameStatus.message && (
                <p
                  className={`mt-1 text-[11px] flex items-center gap-1 ${
                    usernameStatus.state === 'available'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : usernameStatus.state === 'checking'
                        ? 'text-zinc-400'
                        : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {usernameStatus.state === 'checking' && <Loader2 className="w-3 h-3 animate-spin" />}
                  {usernameStatus.state === 'available' && <Check className="w-3 h-3" />}
                  <span>{usernameStatus.message}</span>
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-500 mb-1">О себе</label>
              <input
                type="text"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={200}
                className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm custom-font-color focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/50"
              />
            </div>

            <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
              <span className="text-xs text-zinc-700 dark:text-zinc-300">
                Показывать меня в поиске контактов
              </span>
              <input
                type="checkbox"
                checked={discoverable}
                onChange={(e) => setDiscoverable(e.target.checked)}
                className="w-4 h-4 accent-[#7C3AED]"
              />
            </label>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="w-full py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {saving ? 'Сохранение...' : 'Сохранить изменения'}
            </button>
          </div>

          {/* E2EE Key Management */}
          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold custom-font-color">
              <KeyRound className="w-4 h-4 text-emerald-500" />
              <span>Ключ шифрования устройства (ECDH P-256)</span>
            </div>
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-black border border-zinc-200 dark:border-zinc-800 font-mono text-[11px] tabular-nums text-zinc-500 break-all">
              Отпечаток: {identityKeys.fingerprint}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyBackup()}
                className="flex-1 py-2 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedBackup ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    Скопировано
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Копировать ключ
                  </>
                )}
              </button>
              <a
                href={`data:text/plain;charset=utf-8,${encodeURIComponent(backupString)}`}
                download={`gramline_key_${currentUser.username}.txt`}
                className="py-2 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-medium flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Скачать
              </a>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={importInput}
                onChange={(e) => setImportInput(e.target.value)}
                placeholder="Вставьте резервный ключ..."
                className="flex-1 h-9 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none"
              />
              <button
                type="button"
                disabled={!importInput.trim()}
                onClick={() => void handleImport()}
                className="h-9 px-3 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-40 text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Импорт
              </button>
            </div>
          </div>

          {savedNote && (
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-xs text-emerald-600 dark:text-emerald-400">
              {savedNote}
            </div>
          )}
          {error && (
            <div className="p-2.5 rounded-xl bg-zinc-900 text-white border border-violet-500/40 text-xs">
              {error}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 flex justify-between items-center">
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="px-3.5 py-2 rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Выйти
          </button>
          <span className="text-[11px] text-zinc-400">Matrix Studio</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-medium cursor-pointer"
          >
            Готово
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * Encryption & Ciphertext Inspector Modal
 * ========================================================================= */
interface EncryptionInspectorModalProps {
  chat: Chat;
  safetyCode: { hex: string; emojis: string[] } | null;
  inspectedMessage: DecryptedMessage | null;
  recentMessages: DecryptedMessage[];
  onSelectMessage: (msg: DecryptedMessage) => void;
  onClose: () => void;
}

export function EncryptionInspectorModal({
  chat,
  safetyCode,
  inspectedMessage,
  recentMessages,
  onSelectMessage,
  onClose,
}: EncryptionInspectorModalProps) {
  const target = inspectedMessage ?? recentMessages[recentMessages.length - 1] ?? null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white dark:bg-[#0D0D0D] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-500" />
            <h3 className="text-base font-semibold custom-font-color">Инспектор шифрования E2EE</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="p-1.5 rounded-xl text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto thin-scrollbar p-5 space-y-5">
          {safetyCode && (
            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-black border border-zinc-200 dark:border-zinc-800 space-y-2 text-center">
              <div className="text-xs font-medium text-zinc-500">Контрольный код безопасности</div>
              <div className="text-2xl tracking-widest">{safetyCode.emojis.join('  ')}</div>
              <div className="text-xs font-mono tabular-nums text-zinc-600 dark:text-zinc-300 break-all">
                {safetyCode.hex}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="text-xs font-semibold custom-font-color flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#7C3AED]" />
              <span>Что хранится в базе Firestore</span>
            </div>

            {recentMessages.length > 0 && (
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {recentMessages.slice(-6).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMessage(m)}
                    className={`px-2.5 py-1 rounded-lg text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                      target?.id === m.id
                        ? 'bg-[#7C3AED] text-white'
                        : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {m.senderName}: {m.type === 'text' ? m.decryptedText.slice(0, 14) : m.type}
                  </button>
                ))}
              </div>
            )}

            {target ? (
              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-black border border-zinc-200 dark:border-zinc-800 space-y-1">
                  <div className="text-[11px] font-medium text-zinc-400">Алгоритм</div>
                  <div className="font-mono">
                    {target.algorithm || (chat.type === 'group' ? 'AES256-GCM-GROUP' : 'ECDH-P256-AES256-GCM')}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-black border border-zinc-200 dark:border-zinc-800 space-y-1">
                  <div className="text-[11px] font-medium text-zinc-400">Вектор IV (Base64)</div>
                  <div className="font-mono break-all">{target.iv || '—'}</div>
                </div>

                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-black border border-zinc-200 dark:border-zinc-800 space-y-1">
                  <div className="text-[11px] font-medium text-zinc-400">Шифротекст (Ciphertext)</div>
                  <div className="font-mono text-[11px] text-[#7C3AED] dark:text-[#A78BFA] break-all max-h-28 overflow-y-auto">
                    {target.ciphertext.slice(0, 420)}
                    {target.ciphertext.length > 420 ? '...' : ''}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-emerald-500/10 space-y-1">
                  <div className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    Расшифровано локально
                  </div>
                  <div className="custom-font-color break-words">{target.decryptedText}</div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-zinc-400">Отправьте сообщение, чтобы увидеть шифротекст.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * Dedicated Username Picker & Firebase Availability Modal
 * ========================================================================= */
interface UsernameModalProps {
  currentUser: UserPublicProfile;
  onSaveUsername: (username: string) => Promise<void>;
  onClose: () => void;
}

function buildUsernameSuggestions(user: UserPublicProfile): string[] {
  const baseFromName = user.displayName
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  const uidTail = user.uid.replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 4) || '01';
  const curBase = (user.usernameLower || user.username || 'user').replace(/_[a-z0-9]{2,4}$/, '');
  const candidates = [
    baseFromName.length >= 3 ? baseFromName.slice(0, 24) : '',
    curBase.length >= 3 ? `${curBase.slice(0, 24)}_${uidTail}` : '',
    `nova_${uidTail}`,
  ];
  const unique: string[] = [];
  for (const c of candidates) {
    if (c && /^[a-z0-9_]{3,32}$/.test(c) && c !== (user.usernameLower || user.username).toLowerCase() && !unique.includes(c)) {
      unique.push(c);
    }
  }
  return unique.slice(0, 3);
}

export function UsernameModal({
  currentUser,
  onSaveUsername,
  onClose,
}: UsernameModalProps) {
  const [value, setValue] = useState(currentUser.username);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<{
    state: 'same' | 'checking' | 'available' | 'taken' | 'invalid';
    message: string;
  }>({ state: 'same', message: `Текущий адрес: @${currentUser.username}` });

  const suggestions = buildUsernameSuggestions(currentUser);
  const parsed = validateUsernameInput(value);

  useEffect(() => {
    setError(null);
    const check = validateUsernameInput(value);
    if (!check.valid) {
      setStatus({ state: 'invalid', message: check.error || 'Некорректный формат' });
      return;
    }
    if (check.lower === (currentUser.usernameLower || currentUser.username).toLowerCase()) {
      setStatus({ state: 'same', message: `Сохранён в Firebase: @${currentUser.username}` });
      return;
    }

    let cancelled = false;
    setStatus({ state: 'checking', message: 'Проверка доступности в Firebase...' });
    const timer = window.setTimeout(() => {
      void checkUsernameAvailability(check.clean, currentUser.uid)
        .then((res) => {
          if (cancelled) return;
          if (!res.valid) {
            setStatus({ state: 'invalid', message: res.reason || 'Некорректный формат' });
          } else if (res.available) {
            setStatus({ state: 'available', message: `@${res.clean} свободен в Firebase` });
          } else {
            setStatus({ state: 'taken', message: res.reason || 'Уже занят' });
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setStatus({
              state: 'invalid',
              message: err instanceof Error ? err.message : 'Ошибка проверки в Firebase',
            });
          }
        });
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [value, currentUser.uid, currentUser.username, currentUser.usernameLower]);

  const handleSubmit = async () => {
    if (!parsed.valid || status.state === 'taken' || status.state === 'checking') return;
    setSaving(true);
    setError(null);
    try {
      await onSaveUsername(parsed.clean);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить @username');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#0D0D0D] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AtSign className="w-4 h-4 text-[#7C3AED] dark:text-[#A78BFA]" />
            <h3 className="text-base font-semibold custom-font-color">Выбор @username</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="p-1.5 rounded-xl text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-black border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] text-zinc-400">Отображается в Firebase</div>
              <div className="text-sm font-semibold text-[#7C3AED] dark:text-[#A78BFA] truncate">
                @{currentUser.username}
              </div>
            </div>
            <span className="text-[11px] font-mono text-zinc-400 shrink-0">
              {currentUser.usernameLower || currentUser.username.toLowerCase()}
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-500 mb-1.5">
              Новый @username (3–32 символа: латиница, цифры, _)
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-[#7C3AED] dark:text-[#A78BFA]">
                @
              </span>
              <input
                type="text"
                value={value}
                onChange={(e) => setValue(e.target.value.replace(/^@+/, ''))}
                maxLength={32}
                placeholder="alex_matrix"
                autoFocus
                className="w-full h-11 pl-7 pr-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm custom-font-color focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/50"
              />
            </div>

            <div
              className={`mt-2 text-xs flex items-center gap-1.5 ${
                status.state === 'available'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : status.state === 'taken' || status.state === 'invalid'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              {status.state === 'checking' && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
              {status.state === 'available' && <Check className="w-3.5 h-3.5 shrink-0" />}
              <span>{status.message}</span>
            </div>
          </div>

          {suggestions.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] text-zinc-400">Быстрые варианты:</div>
              <div className="flex flex-wrap gap-1.5">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setValue(s)}
                    className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-[#7C3AED]/15 text-xs font-medium text-[#7C3AED] dark:text-[#A78BFA] cursor-pointer transition-colors"
                  >
                    @{s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-zinc-900 text-white border border-violet-500/40 text-xs">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-medium custom-font-color cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="button"
              disabled={
                saving ||
                !parsed.valid ||
                status.state === 'checking' ||
                status.state === 'taken' ||
                status.state === 'invalid'
              }
              onClick={() => void handleSubmit()}
              className="px-4 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
            >
              {saving ? 'Сохранение...' : 'Сохранить в Firebase'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
