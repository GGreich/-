import { useState } from 'react';
import {
  Flag,
  Heart,
  Maximize2,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Video,
  Youtube,
} from 'lucide-react';
import {
  extractYouTubeVideoId,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
} from '../lib/youtube';
import type { UserPublicProfile, VideoPost } from '../types/messenger';
import { Avatar } from './Avatar';
import { PremiumBadge } from './PremiumBadge';
import { StoriesBar } from './StoriesBar';

interface VideosViewProps {
  currentUser: UserPublicProfile;
  isAdmin: boolean;
  videos: VideoPost[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onOpenAddStory: () => void;
  onOpenStoryViewer: (index: number) => void;
  onToggleLike: (video: VideoPost) => Promise<void>;
  onReport: (video: VideoPost) => Promise<void>;
  onDelete: (videoId: string) => Promise<void>;
  onBackToChats?: () => void;
}

export function VideosView({
  currentUser,
  isAdmin,
  videos,
  loading,
  onRefresh,
  onOpenAddStory,
  onOpenStoryViewer,
  onToggleLike,
  onReport,
  onDelete,
  onBackToChats,
}: VideosViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [feedFilter, setFeedFilter] = useState<'all' | 'youtube' | 'stories'>('all');
  const [playingYtIds, setPlayingYtIds] = useState<Record<string, boolean>>({});
  const [thumbErrorIds, setThumbErrorIds] = useState<Record<string, boolean>>({});

  const filteredVideos = videos.filter((v) => {
    const isYt = Boolean(extractYouTubeVideoId(v.videoUrl));
    if (feedFilter === 'youtube' && !isYt) return false;
    if (feedFilter === 'stories' && isYt) return false;

    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      v.title.toLowerCase().includes(q) ||
      v.description.toLowerCase().includes(q) ||
      v.authorName.toLowerCase().includes(q) ||
      v.authorUsername.toLowerCase().includes(q)
    );
  });

  return (
    <section className="flex-1 h-full flex flex-col bg-zinc-50 dark:bg-black text-black dark:text-white overflow-hidden">
      {/* Header */}
      <header className="h-14 px-4 sm:px-6 flex items-center justify-between gap-3 bg-white dark:bg-[#0A0A0A] border-b border-zinc-200 dark:border-zinc-800 shrink-0">
        <div className="flex items-center gap-2.5">
          {onBackToChats && (
            <button
              type="button"
              onClick={onBackToChats}
              aria-label="Назад к чатам"
              className="md:hidden min-h-[38px] min-w-[38px] -ml-1 rounded-xl flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer text-xs font-semibold"
            >
              ←
            </button>
          )}
          <Video className="w-5 h-5 text-[#7C3AED] dark:text-[#A78BFA]" />
          <h2 className="text-base font-semibold custom-font-color">Видосы и YouTube</h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void onRefresh()}
            title="Обновить ленту"
            aria-label="Обновить ленту"
            className="min-h-[36px] min-w-[36px] rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-600 dark:text-zinc-300 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onOpenAddStory}
            className="px-3.5 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Добавить видео
          </button>
        </div>
      </header>

      {/* Telegram-style Stories Strip */}
      <div className="bg-white dark:bg-[#0A0A0A] border-b border-zinc-200 dark:border-zinc-800 shrink-0">
        <StoriesBar
          currentUser={currentUser}
          stories={videos}
          onAddStory={onOpenAddStory}
          onSelectStory={onOpenStoryViewer}
        />
      </div>

      {/* Filter Tabs + Search + Strict 18+ Policy Notice */}
      <div className="px-4 sm:px-6 py-2.5 bg-white dark:bg-[#0A0A0A] border-b border-zinc-200 dark:border-zinc-800 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="inline-flex p-0.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 shrink-0 overflow-x-auto">
            {([
              { id: 'all', label: 'Все' },
              { id: 'youtube', label: 'YouTube' },
              { id: 'stories', label: 'Сторис' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFeedFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap flex items-center gap-1 ${
                  feedFilter === tab.id
                    ? 'bg-white dark:bg-black custom-font-color shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-black dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 truncate">
            <ShieldAlert className="w-4 h-4 text-[#7C3AED] dark:text-[#A78BFA] shrink-0" />
            <span className="truncate">
              Строго без 18+: порнография и хентай запрещены.
            </span>
          </div>
        </div>

        <div className="relative lg:w-64 shrink-0">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Поиск в ленте..."
            className="w-full h-9 pl-8 pr-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs custom-font-color placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/50"
          />
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-6">
        {loading ? (
          <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-72 rounded-2xl bg-white dark:bg-[#0D0D0D] border border-zinc-200 dark:border-zinc-800"
              />
            ))}
          </div>
        ) : filteredVideos.length === 0 ? (
          <div className="max-w-md mx-auto mt-16 p-6 rounded-2xl bg-white dark:bg-[#0D0D0D] border border-zinc-200 dark:border-zinc-800 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-violet-500/10 text-[#7C3AED] dark:text-[#A78BFA] flex items-center justify-center mx-auto">
              <Video className="w-6 h-6" />
            </div>
            <h3 className="text-base font-semibold custom-font-color">
              {searchQuery || feedFilter !== 'all' ? 'Ничего не найдено' : 'Историй и видео пока нет'}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Запишите вертикальную историю с камеры, добавьте ролик или вставьте ссылку на YouTube.
            </p>
            <button
              type="button"
              onClick={onOpenAddStory}
              className="px-4 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold cursor-pointer"
            >
              Добавить видео / историю
            </button>
          </div>
        ) : (
          <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredVideos.map((v) => {
              const originalIndex = videos.findIndex((item) => item.id === v.id);
              const likeCount = Object.keys(v.likes || {}).length;
              const isLiked = Boolean(v.likes?.[currentUser.uid]);
              const reportCount = Object.keys(v.reports || {}).length;
              const canDelete = v.authorUid === currentUser.uid || isAdmin;
              const ytId = extractYouTubeVideoId(v.videoUrl);
              const isPlayingYt = Boolean(playingYtIds[v.id]);
              const thumbBroken = Boolean(thumbErrorIds[v.id]);

              return (
                <article
                  key={v.id}
                  className="rounded-2xl bg-white dark:bg-[#0D0D0D] border border-zinc-200 dark:border-zinc-800 overflow-hidden flex flex-col"
                >
                  <div className="bg-black aspect-video relative flex items-center justify-center">
                    {ytId ? (
                      isPlayingYt ? (
                        <iframe
                          src={getYouTubeEmbedUrl(ytId, true)}
                          title={v.title}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                          className="w-full h-full border-0"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setPlayingYtIds((prev) => ({ ...prev, [v.id]: true }))
                          }
                          className="w-full h-full relative flex items-center justify-center cursor-pointer group"
                          aria-label={`Смотреть ${v.title} с YouTube`}
                        >
                          {!thumbBroken ? (
                            <img
                              src={getYouTubeThumbnailUrl(ytId)}
                              alt={v.title}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setThumbErrorIds((prev) => ({ ...prev, [v.id]: true }))
                              }
                              className="w-full h-full object-cover opacity-85 group-hover:opacity-100 transition-opacity"
                            />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-black via-zinc-900 to-[#2e1065] flex items-center justify-center">
                              <Youtube className="w-12 h-12 text-[#A78BFA]" />
                            </div>
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent flex items-center justify-center">
                            <div className="w-14 h-14 rounded-full bg-[#7C3AED] group-hover:bg-[#6D28D9] text-white flex items-center justify-center shadow-xl transition-transform group-hover:scale-105">
                              <Play className="w-6 h-6 translate-x-0.5 fill-current" />
                            </div>
                          </div>
                          <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-black/80 text-white text-[11px] font-medium flex items-center gap-1">
                            <Youtube className="w-3.5 h-3.5 text-[#A78BFA]" />
                            YouTube
                          </span>
                        </button>
                      )
                    ) : (
                      <video
                        src={v.videoUrl}
                        controls
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-contain"
                      />
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenStoryViewer(originalIndex >= 0 ? originalIndex : 0)}
                      title={ytId ? 'Смотреть в YouTube-плеере' : 'Открыть как Telegram Сторис'}
                      aria-label={ytId ? 'Смотреть в YouTube-плеере' : 'Открыть в режиме историй'}
                      className="absolute top-2.5 right-2.5 p-2 rounded-lg bg-black/75 hover:bg-black text-white cursor-pointer"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenStoryViewer(originalIndex >= 0 ? originalIndex : 0)}
                          className="text-left text-sm font-semibold custom-font-color hover:underline line-clamp-2 cursor-pointer"
                        >
                          {v.title}
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => void onDelete(v.id)}
                            title="Удалить видео"
                            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      {v.description && (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 line-clamp-2">
                          {v.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar name={v.authorName} color="#7C3AED" size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <span className="text-xs font-medium truncate">{v.authorName}</span>
                            {v.authorIsPremium && <PremiumBadge size="sm" />}
                          </div>
                          <div className="text-[11px] text-zinc-400 truncate">
                            @{v.authorUsername}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void onToggleLike(v)}
                          className={`px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors ${
                            isLiked
                              ? 'bg-[#7C3AED] text-white'
                              : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800'
                          }`}
                        >
                          <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
                          <span className="tabular-nums">{likeCount}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void onReport(v)}
                          title="Пожаловаться на 18+ или нарушение"
                          className="px-2 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-500 dark:text-zinc-400 text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <Flag className="w-3.5 h-3.5" />
                          {reportCount > 0 && <span className="tabular-nums">{reportCount}</span>}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
