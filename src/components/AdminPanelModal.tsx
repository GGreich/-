import { useEffect, useState } from 'react';
import { Shield, Star, Trash2, Video, X } from 'lucide-react';
import {
  adminSetUserPremium,
  deleteVideoPost,
  fetchAllUsersForAdmin,
  fetchVideosFeed,
} from '../lib/messengerService';
import type { UserPublicProfile, VideoPost } from '../types/messenger';
import { Avatar } from './Avatar';
import { PremiumBadge } from './PremiumBadge';

interface AdminPanelModalProps {
  currentUser: UserPublicProfile;
  onClose: () => void;
  onCurrentUserUpdated: () => Promise<void>;
}

export function AdminPanelModal({
  currentUser,
  onClose,
  onCurrentUserUpdated,
}: AdminPanelModalProps) {
  const [tab, setTab] = useState<'users' | 'videos'>('users');
  const [users, setUsers] = useState<UserPublicProfile[]>([]);
  const [videos, setVideos] = useState<VideoPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [uList, vList] = await Promise.all([
        fetchAllUsersForAdmin(),
        fetchVideosFeed(),
      ]);
      setUsers(uList);
      setVideos(vList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Нет прав администратора');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const togglePremium = async (user: UserPublicProfile) => {
    setBusyUid(user.uid);
    try {
      await adminSetUserPremium(user.uid, !user.isPremium);
      setUsers((prev) =>
        prev.map((u) => (u.uid === user.uid ? { ...u, isPremium: !user.isPremium } : u)),
      );
      if (user.uid === currentUser.uid) {
        await onCurrentUserUpdated();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка обновления Premium');
    } finally {
      setBusyUid(null);
    }
  };

  const handleDeleteVideo = async (videoId: string) => {
    await deleteVideoPost(videoId);
    setVideos((prev) => prev.filter((v) => v.id !== videoId));
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-white dark:bg-[#0D0D0D] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-[#7C3AED] dark:text-[#A78BFA]" />
            <h3 className="text-base font-semibold">Панель администратора</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="p-1.5 rounded-xl text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-3">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setTab('users')}
              className={`py-2 rounded-lg text-xs font-medium cursor-pointer ${
                tab === 'users'
                  ? 'bg-white dark:bg-black text-black dark:text-white shadow-xs'
                  : 'text-zinc-500'
              }`}
            >
              Пользователи и Premium ({users.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('videos')}
              className={`py-2 rounded-lg text-xs font-medium cursor-pointer ${
                tab === 'videos'
                  ? 'bg-white dark:bg-black text-black dark:text-white shadow-xs'
                  : 'text-zinc-500'
              }`}
            >
              Модерация видосов ({videos.length})
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto thin-scrollbar p-5 space-y-2.5">
          {error && (
            <div className="p-3 rounded-xl bg-zinc-900 text-white text-xs border border-violet-500/40">
              {error}
            </div>
          )}

          {loading ? (
            <p className="text-xs text-zinc-400 text-center py-8">Загрузка данных...</p>
          ) : tab === 'users' ? (
            users.map((u) => (
              <div
                key={u.uid}
                className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={u.displayName} color={u.avatarColor} photoURL={u.photoURL} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-medium truncate">{u.displayName}</span>
                      {u.isPremium && <PremiumBadge size="sm" />}
                      {u.uid === currentUser.uid && (
                        <span className="text-[11px] font-mono text-[#7C3AED] dark:text-[#A78BFA]">
                          admin
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-zinc-400 truncate">@{u.username}</div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busyUid === u.uid}
                    onClick={() => void togglePremium(u)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                      u.isPremium
                        ? 'bg-[#7C3AED] text-white hover:bg-[#6D28D9]'
                        : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <Star className={`w-3.5 h-3.5 ${u.isPremium ? 'fill-current' : ''}`} />
                    {u.isPremium ? 'Снять Premium' : 'Выдать Premium'}
                  </button>
                </div>
              </div>
            ))
          ) : videos.length === 0 ? (
            <p className="text-xs text-zinc-400 text-center py-8">Видео отсутствуют</p>
          ) : (
            videos.map((v) => {
              const reportsCount = Object.keys(v.reports || {}).length;
              return (
                <div
                  key={v.id}
                  className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center shrink-0">
                      <Video className="w-4 h-4 text-[#7C3AED]" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{v.title}</div>
                      <div className="text-xs text-zinc-400 truncate">
                        @{v.authorUsername} · жалоб: {reportsCount}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteVideo(v.id)}
                    className="px-3 py-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-800 hover:bg-black text-white text-xs font-medium flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Удалить
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
