import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Bot,
  Loader2,
  Lock,
  Menu,
  MessageSquare,
  Moon,
  Pencil,
  Search,
  Shield,
  SquarePen,
  Sun,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { searchUsersByUsername } from '../lib/messengerService';
import type { Chat, ChatType, CreatedBot, UserPublicProfile, VideoPost } from '../types/messenger';
import { Avatar } from './Avatar';
import { SuperNovaLogo, SuperNovaTitle } from './BrandMark';
import { PremiumBadge } from './PremiumBadge';
import { StoriesBar } from './StoriesBar';

interface SidebarProps {
  currentUser: UserPublicProfile;
  isAdmin: boolean;
  activeSection: 'chats' | 'videos';
  onChangeSection: (section: 'chats' | 'videos') => void;
  chats: Chat[];
  stories: VideoPost[];
  chatPreviews: Record<string, string>;
  unreadMap: Record<string, boolean>;
  usersById: Record<string, UserPublicProfile>;
  discoverableUsers: UserPublicProfile[];
  activeBots: CreatedBot[];
  activeChatId: string | null;
  isDark: boolean;
  onSelectChat: (chatId: string) => void;
  onOpenNewChat: () => void;
  onOpenProfile: () => void;
  onOpenUsernamePicker: () => void;
  onOpenAdminPanel: () => void;
  onOpenMotherModal: () => void;
  onOpenAddStory: () => void;
  onOpenStoryViewer: (index: number) => void;
  onToggleTheme: () => void;
  onStartDirectChat: (peer: UserPublicProfile, isSecret: boolean) => Promise<void>;
  onOpenCustomBot: (bot: CreatedBot) => Promise<void>;
  onRefreshDirectory?: () => Promise<void>;
}

type FilterTab = 'all' | 'direct' | 'secret' | 'group' | 'bot';

function formatShortTime(ts: Chat['lastMessageAt'] | undefined): string {
  if (!ts || typeof ts.toDate !== 'function') return '';
  const date = ts.toDate();
  const now = new Date();
  const sameDay =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (sameDay) {
    return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
}

export function Sidebar({
  currentUser,
  isAdmin,
  activeSection,
  onChangeSection,
  chats,
  stories,
  chatPreviews,
  unreadMap,
  usersById,
  discoverableUsers,
  activeBots,
  activeChatId,
  isDark,
  onSelectChat,
  onOpenNewChat,
  onOpenProfile,
  onOpenUsernamePicker,
  onOpenAdminPanel,
  onOpenMotherModal,
  onOpenAddStory,
  onOpenStoryViewer,
  onToggleTheme,
  onStartDirectChat,
  onOpenCustomBot,
  onRefreshDirectory,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [startingUid, setStartingUid] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [remoteUsers, setRemoteUsers] = useState<UserPublicProfile[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);

  const getChatDisplayInfo = (chat: Chat) => {
    if (chat.type === 'saved') {
      return {
        title: 'Избранное',
        username: '',
        avatarColor: '#7C3AED',
        photoURL: '',
        isOnline: false,
        isPremium: currentUser.isPremium,
      };
    }
    if (chat.type === 'bot') {
      return {
        title: chat.title || 'Бот',
        username: '',
        avatarColor: chat.avatarColor || '#6D28D9',
        photoURL: '',
        isOnline: true,
        isPremium: false,
      };
    }
    if (chat.type === 'direct' || chat.type === 'secret') {
      const peerUid = chat.participantIds.find((id) => id !== currentUser.uid);
      const peer = peerUid ? usersById[peerUid] : undefined;
      return {
        title: peer?.displayName || chat.title || 'Собеседник',
        username: peer?.usernameLower || peer?.username || '',
        avatarColor: peer?.avatarColor || chat.avatarColor,
        photoURL: peer?.photoURL || '',
        isOnline: Boolean(peer?.isOnline),
        isPremium: Boolean(peer?.isPremium),
      };
    }
    return {
      title: chat.title || 'Группа',
      username: '',
      avatarColor: chat.avatarColor,
      photoURL: '',
      isOnline: false,
      isPremium: false,
    };
  };

  const normalizedQuery = searchQuery.trim().toLowerCase().replace(/^@+/, '');

  useEffect(() => {
    if (!normalizedQuery) {
      setRemoteUsers([]);
      setSearchingUsers(false);
      setSearchError(null);
      return;
    }

    let cancelled = false;
    setSearchingUsers(true);
    setSearchError(null);
    const timer = window.setTimeout(() => {
      void searchUsersByUsername(searchQuery, currentUser.uid)
        .then((found) => {
          if (!cancelled) {
            setRemoteUsers(found);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setSearchError(err instanceof Error ? err.message : 'Ошибка поиска в Firebase');
          }
        })
        .finally(() => {
          if (!cancelled) setSearchingUsers(false);
        });
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, normalizedQuery, currentUser.uid]);

  const filteredChats = useMemo(() => {
    return chats.filter((chat) => {
      if (activeTab !== 'all') {
        if (activeTab === 'direct' && chat.type !== 'direct' && chat.type !== 'saved') {
          return false;
        }
        if (activeTab === 'secret' && chat.type !== 'secret') return false;
        if (activeTab === 'group' && chat.type !== 'group') return false;
        if (activeTab === 'bot' && chat.type !== 'bot') return false;
      }
      if (!normalizedQuery) return true;
      const info = getChatDisplayInfo(chat);
      const preview = chatPreviews[chat.id] || '';
      return (
        info.title.toLowerCase().includes(normalizedQuery) ||
        info.username.toLowerCase().includes(normalizedQuery) ||
        preview.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [chats, activeTab, normalizedQuery, chatPreviews, usersById, currentUser.uid]);

  const matchedGlobalUsers = useMemo(() => {
    if (!normalizedQuery) return [];
    const byUid = new Map<string, UserPublicProfile>();
    for (const u of remoteUsers) {
      byUid.set(u.uid, u);
    }
    for (const u of discoverableUsers) {
      const name = (u.displayName || '').toLowerCase();
      const uname = (u.usernameLower || u.username || '').toLowerCase();
      if (name.includes(normalizedQuery) || uname.includes(normalizedQuery)) {
        if (!byUid.has(u.uid)) byUid.set(u.uid, u);
      }
    }
    return Array.from(byUid.values()).slice(0, 15);
  }, [remoteUsers, discoverableUsers, normalizedQuery]);

  const matchedBots = useMemo(() => {
    if (!normalizedQuery) return [];
    return activeBots
      .filter((b) => {
        const name = (b.name || '').toLowerCase();
        const uname = (b.usernameLower || b.username || '').toLowerCase();
        return name.includes(normalizedQuery) || uname.includes(normalizedQuery);
      })
      .slice(0, 6);
  }, [activeBots, normalizedQuery]);

  const filterTabs: { id: FilterTab; label: string }[] = [
    { id: 'all', label: 'Все' },
    { id: 'direct', label: 'Личные' },
    { id: 'secret', label: 'Секрет' },
    { id: 'group', label: 'Группы' },
    { id: 'bot', label: 'Боты' },
  ];

  const getTypeIcon = (type: ChatType) => {
    if (type === 'secret') return <Lock className="w-3.5 h-3.5 text-emerald-500 shrink-0" />;
    if (type === 'group') return <Users className="w-3.5 h-3.5 text-zinc-400 shrink-0" />;
    if (type === 'saved') return <Bookmark className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#A78BFA] shrink-0" />;
    if (type === 'bot') return <Bot className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#A78BFA] shrink-0" />;
    return null;
  };

  return (
    <aside className="w-full md:w-[340px] lg:w-[360px] shrink-0 h-full flex flex-col bg-white dark:bg-[#0A0A0A] border-r border-zinc-200 dark:border-zinc-800">
      {/* Brand Bar */}
      <div className="px-3.5 pt-3 pb-1 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <SuperNovaLogo size="sm" />
          <SuperNovaTitle size="sm" />
        </div>
        <button
          type="button"
          onClick={onOpenUsernamePicker}
          title="Выбрать или изменить @username в Firebase"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-[#7C3AED] dark:text-[#A78BFA] hover:bg-[#7C3AED]/10 transition-colors truncate max-w-[155px] cursor-pointer"
        >
          <span className="truncate">@{currentUser.username}</span>
          <Pencil className="w-3 h-3 shrink-0 opacity-75" />
        </button>
      </div>

      {/* Primary Section Switcher: Chats vs Videos */}
      <div className="px-3 pt-2 pb-2 flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenProfile}
          aria-label="Профиль и настройки"
          title="Профиль, шрифт и ключи"
          className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer relative"
        >
          <Menu className="w-5 h-5" />
          {currentUser.isPremium && (
            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#8B5CF6]" />
          )}
        </button>

        <div className="flex-1 grid grid-cols-2 gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => onChangeSection('chats')}
            className={`py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              activeSection === 'chats'
                ? 'bg-white dark:bg-black custom-font-color shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Чаты
          </button>
          <button
            type="button"
            onClick={() => onChangeSection('videos')}
            className={`py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              activeSection === 'videos'
                ? 'bg-white dark:bg-black custom-font-color shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <Video className="w-3.5 h-3.5" />
            Видосы
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="Сменить тему"
          title={isDark ? 'Дневная тема (белая)' : 'Ночная тема (чёрная)'}
          className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      {/* Search & Quick Actions */}
      <div className="px-3 pb-2 flex items-center gap-1.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => {
              if (onRefreshDirectory) void onRefreshDirectory();
            }}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchError(null);
            }}
            placeholder="Поиск чатов, @людей и ботов"
            className="w-full h-10 pl-9 pr-8 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm text-black dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/50"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSearchError(null);
              }}
              aria-label="Очистить поиск"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenMotherModal}
          title="@Mother — конструктор ботов"
          aria-label="Конструктор ботов Mother"
          className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center bg-zinc-100 dark:bg-zinc-900 text-[#7C3AED] dark:text-[#A78BFA] hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          <Bot className="w-4 h-4" />
        </button>

        {isAdmin && (
          <button
            type="button"
            onClick={onOpenAdminPanel}
            title="Панель администратора (выдача Premium)"
            aria-label="Панель администратора"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center bg-zinc-100 dark:bg-zinc-900 text-[#7C3AED] dark:text-[#A78BFA] hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <Shield className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={onOpenNewChat}
          aria-label="Создать чат"
          title="Новый чат или группа"
          className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center bg-[#7C3AED] hover:bg-[#6D28D9] text-white transition-colors cursor-pointer"
        >
          <SquarePen className="w-4 h-4" />
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="px-3 pb-2 border-b border-zinc-200 dark:border-zinc-800">
        <div className="grid grid-cols-5 gap-1 p-1 bg-zinc-100 dark:bg-zinc-900 rounded-xl">
          {filterTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-1.5 px-1 text-[11px] font-medium rounded-lg transition-colors whitespace-nowrap truncate cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-black custom-font-color shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-black dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Telegram-style Stories Strip */}
      <StoriesBar
        currentUser={currentUser}
        stories={stories}
        compact
        onAddStory={onOpenAddStory}
        onSelectStory={onOpenStoryViewer}
      />

      {/* Chat List & Global Search */}
      <div className="flex-1 overflow-y-auto thin-scrollbar">
        {searchError && (
          <div className="mx-3 mt-2 p-2.5 rounded-xl bg-zinc-900 text-white border border-violet-500/40 text-xs">
            {searchError}
          </div>
        )}

        {normalizedQuery && (matchedGlobalUsers.length > 0 || searchingUsers) && (
          <div className="border-b border-zinc-200 dark:border-zinc-800 py-1">
            <div className="px-4 py-1.5 text-xs font-medium text-zinc-400 flex items-center justify-between">
              <span className="tabular-nums">
                Пользователи ({matchedGlobalUsers.length})
              </span>
              {searchingUsers && (
                <span className="inline-flex items-center gap-1 text-[11px] text-[#7C3AED] dark:text-[#A78BFA]">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Поиск в Firebase...
                </span>
              )}
            </div>
            {matchedGlobalUsers.map((user) => (
              <div
                key={user.uid}
                className="px-3 py-2 min-h-[52px] flex items-center justify-between gap-2 hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors"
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
                      {user.uid === currentUser.uid && (
                        <span className="text-[10px] text-zinc-400 shrink-0">(Вы)</span>
                      )}
                    </div>
                    <div className="text-xs text-zinc-400 truncate">@{user.username}</div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={startingUid === user.uid}
                    onClick={async () => {
                      setStartingUid(user.uid);
                      setSearchError(null);
                      try {
                        await onStartDirectChat(user, false);
                        setSearchQuery('');
                      } catch (err) {
                        setSearchError(
                          err instanceof Error ? err.message : 'Не удалось создать чат',
                        );
                      } finally {
                        setStartingUid(null);
                      }
                    }}
                    className="px-3 py-2 min-h-[44px] rounded-lg text-xs font-medium bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white cursor-pointer"
                  >
                    {startingUid === user.uid ? '...' : 'Чат'}
                  </button>
                  <button
                    type="button"
                    disabled={startingUid === user.uid}
                    onClick={async () => {
                      setStartingUid(user.uid);
                      setSearchError(null);
                      try {
                        await onStartDirectChat(user, true);
                        setSearchQuery('');
                      } catch (err) {
                        setSearchError(
                          err instanceof Error ? err.message : 'Не удалось создать секретный чат',
                        );
                      } finally {
                        setStartingUid(null);
                      }
                    }}
                    title="Секретный чат"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-emerald-500 hover:bg-emerald-500/10 disabled:opacity-50 cursor-pointer"
                  >
                    <Lock className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {normalizedQuery && matchedBots.length > 0 && (
          <div className="border-b border-zinc-200 dark:border-zinc-800 py-1">
            <div className="px-4 py-1.5 text-xs font-medium text-zinc-400">Боты</div>
            {matchedBots.map((bot) => (
              <button
                key={bot.id}
                type="button"
                disabled={startingUid === bot.id}
                onClick={async () => {
                  setStartingUid(bot.id);
                  setSearchError(null);
                  try {
                    await onOpenCustomBot(bot);
                    setSearchQuery('');
                  } catch (err) {
                    setSearchError(err instanceof Error ? err.message : 'Не удалось открыть бота');
                  } finally {
                    setStartingUid(null);
                  }
                }}
                className="w-full px-3 py-2 flex items-center justify-between gap-2 hover:bg-zinc-50 dark:hover:bg-zinc-900 text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-[#7C3AED] text-white flex items-center justify-center shrink-0">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium custom-font-color truncate">{bot.name}</div>
                    <div className="text-xs text-zinc-400 truncate">@{bot.username}</div>
                  </div>
                </div>
                <span className="text-xs font-medium custom-font-color shrink-0">
                  {startingUid === bot.id ? '...' : 'Открыть'}
                </span>
              </button>
            ))}
          </div>
        )}

        {filteredChats.length === 0 ? (
          normalizedQuery && (matchedGlobalUsers.length > 0 || matchedBots.length > 0 || searchingUsers) ? null : (
            <div className="p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-900 text-zinc-400 flex items-center justify-center mx-auto">
                <UserPlus className="w-5 h-5" />
              </div>
              <p className="text-sm font-medium custom-font-color">
                {normalizedQuery ? 'Пользователи и чаты не найдены' : 'Пока нет диалогов'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {normalizedQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchingUsers(true);
                      setSearchError(null);
                      void searchUsersByUsername(searchQuery, currentUser.uid, true)
                        .then((found) => setRemoteUsers(found))
                        .catch((err) =>
                          setSearchError(
                            err instanceof Error ? err.message : 'Ошибка поиска в Firebase',
                          ),
                        )
                        .finally(() => setSearchingUsers(false));
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 custom-font-color text-xs font-medium cursor-pointer"
                  >
                    Обновить из базы
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenNewChat}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium cursor-pointer"
                >
                  <SquarePen className="w-3.5 h-3.5" />
                  Новый чат
                </button>
              </div>
            </div>
          )
        ) : (
          <div className="py-1">
            {filteredChats.map((chat) => {
              const info = getChatDisplayInfo(chat);
              const isActive = activeSection === 'chats' && chat.id === activeChatId;
              const preview = chatPreviews[chat.id] || 'Зашифрованное сообщение';
              const isOwnLast = chat.lastMessageSenderId === currentUser.uid && chat.type !== 'bot';
              const hasUnread = unreadMap[chat.id];

              return (
                <button
                  key={chat.id}
                  type="button"
                  onClick={() => {
                    onChangeSection('chats');
                    onSelectChat(chat.id);
                  }}
                  className={`w-full px-3 py-2.5 min-h-[66px] flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#7C3AED]/12 dark:bg-[#7C3AED]/20'
                      : 'hover:bg-zinc-50 dark:hover:bg-zinc-900'
                  }`}
                >
                  {chat.type === 'bot' ? (
                    <div className="w-11 h-11 rounded-full bg-[#7C3AED] text-white flex items-center justify-center shrink-0">
                      <Bot className="w-5 h-5" />
                    </div>
                  ) : (
                    <Avatar
                      name={info.title}
                      color={info.avatarColor}
                      photoURL={info.photoURL}
                      size="md"
                      isOnline={info.isOnline}
                      isSaved={chat.type === 'saved'}
                      isGroup={chat.type === 'group'}
                      isSecret={chat.type === 'secret'}
                    />
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {getTypeIcon(chat.type)}
                        <span className="text-sm font-semibold custom-font-color truncate">
                          {info.title}
                        </span>
                        {info.isPremium && <PremiumBadge size="sm" />}
                        {(chat.type === 'direct' || chat.type === 'secret') && info.username && (
                          <span className="text-[11px] text-zinc-400 truncate">
                            @{info.username}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] tabular-nums text-zinc-400 shrink-0">
                        {formatShortTime(chat.lastMessageAt)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {chat.lastMessageType !== 'system' && isOwnLast && (
                          <span className="custom-font-color font-medium">Вы: </span>
                        )}
                        {preview}
                      </p>
                      {hasUnread && !isActive && (
                        <span
                          aria-label="Непрочитано"
                          className="w-2.5 h-2.5 rounded-full bg-[#7C3AED] shrink-0"
                        />
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Manufacturer Footer */}
      <div className="px-4 py-2.5 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0A0A0A] flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400 shrink-0">
        <span>Производитель</span>
        <span className="font-semibold custom-font-color">Matrix Studio</span>
      </div>
    </aside>
  );
}
