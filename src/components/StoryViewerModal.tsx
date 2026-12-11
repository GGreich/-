import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Flag,
  Heart,
  Pause,
  Play,
  Trash2,
  Video,
  Volume2,
  VolumeX,
  X,
  Youtube,
} from 'lucide-react';
import type { UserPublicProfile, VideoPost } from '../types/messenger';
import {
  extractYouTubeVideoId,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
  getYouTubeWatchUrl,
} from '../lib/youtube';
import { Avatar } from './Avatar';
import { PremiumBadge } from './PremiumBadge';

interface StoryViewerModalProps {
  stories: VideoPost[];
  initialIndex: number;
  currentUser: UserPublicProfile;
  isAdmin: boolean;
  onClose: () => void;
  onToggleLike: (video: VideoPost) => Promise<void>;
  onReport: (video: VideoPost) => Promise<void>;
  onDelete: (videoId: string) => Promise<void>;
}

export function StoryViewerModal({
  stories,
  initialIndex,
  currentUser,
  isAdmin,
  onClose,
  onToggleLike,
  onReport,
  onDelete,
}: StoryViewerModalProps) {
  const [index, setIndex] = useState(
    Math.min(Math.max(0, initialIndex), Math.max(0, stories.length - 1)),
  );
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [busyAction, setBusyAction] = useState(false);
  const [thumbErrors, setThumbErrors] = useState<Record<string, boolean>>({});
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const story = stories[index];
  const ytId = story ? extractYouTubeVideoId(story.videoUrl) : null;

  useEffect(() => {
    if (stories.length === 0) {
      onClose();
      return;
    }
    if (index >= stories.length) {
      setIndex(stories.length - 1);
    }
  }, [stories.length, index, onClose]);

  useEffect(() => {
    setProgress(0);
    setPaused(false);
  }, [index, story?.id]);

  const goNext = () => {
    if (index < stories.length - 1) {
      setIndex((i) => i + 1);
    } else {
      onClose();
    }
  };

  const goPrev = () => {
    if (index > 0) {
      setIndex((i) => i - 1);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (!ytId && e.key === 'ArrowRight') {
        if (index < stories.length - 1) setIndex((i) => i + 1);
        else onClose();
      }
      if (!ytId && e.key === 'ArrowLeft') {
        if (index > 0) setIndex((i) => i - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [index, stories.length, ytId, onClose]);

  if (!story) return null;

  const togglePlayPause = () => {
    const next = !paused;
    setPaused(next);
    if (videoRef.current) {
      if (next) {
        videoRef.current.pause();
      } else {
        void videoRef.current.play().catch(() => setPaused(true));
      }
    }
  };

  const runAction = async (fn: () => Promise<void>) => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      await fn();
    } finally {
      setBusyAction(false);
    }
  };

  const likeCount = Object.keys(story.likes || {}).length;
  const isLiked = Boolean(story.likes?.[currentUser.uid]);
  const isExternalPreview = story.id.startsWith('yt_preview_');
  const canDelete = !isExternalPreview && (story.authorUid === currentUser.uid || isAdmin);

  // Dedicated YouTube Watch Theater Mode (16:9 widescreen player + channel/info + Up Next playlist)
  if (ytId) {
    const otherVideos = stories
      .map((item, idx) => ({ item, idx, itemYtId: extractYouTubeVideoId(item.videoUrl) }))
      .filter((entry) => entry.idx !== index);

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Просмотр YouTube: ${story.title}`}
        className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col text-white overflow-hidden"
      >
        {/* Top YouTube Watch Bar */}
        <header className="h-14 px-4 sm:px-6 border-b border-zinc-800 bg-[#0A0A0A] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#7C3AED]/20 text-[#C084FC] flex items-center justify-center shrink-0">
              <Youtube className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#C084FC]">YouTube Онлайн</div>
              <div className="text-sm font-semibold text-white truncate">{story.title}</div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={getYouTubeWatchUrl(ytId)}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-zinc-200 flex items-center gap-1.5 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Открыть на YouTube</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть плеер"
              className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Main YouTube Watch Content */}
        <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-6">
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left / Primary Column: 16:9 YouTube Player + Details */}
            <div className="lg:col-span-8 space-y-4">
              <div className="w-full aspect-video rounded-2xl overflow-hidden bg-black border border-zinc-800 shadow-2xl">
                <iframe
                  key={ytId}
                  src={getYouTubeEmbedUrl(ytId, true)}
                  title={story.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              </div>

              <div className="space-y-3">
                <h1 className="text-lg sm:text-xl font-bold text-white leading-snug">
                  {story.title}
                </h1>

                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-800">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={story.authorName} color="#7C3AED" size="md" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-white truncate">
                          {story.authorName}
                        </span>
                        {story.authorIsPremium && <PremiumBadge size="sm" />}
                      </div>
                      <div className="text-xs text-zinc-400 truncate">
                        @{story.authorUsername}
                      </div>
                    </div>
                  </div>

                  {!isExternalPreview && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void runAction(() => onToggleLike(story))}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60 ${
                          isLiked
                            ? 'bg-[#7C3AED] text-white'
                            : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-800'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                        <span className="tabular-nums">{likeCount}</span>
                      </button>

                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void runAction(() => onReport(story))}
                        title="Пожаловаться на 18+ или нарушение"
                        className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <Flag className="w-3.5 h-3.5" />
                        <span>Жалоба</span>
                      </button>

                      {canDelete && (
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() =>
                            void runAction(async () => {
                              await onDelete(story.id);
                              if (stories.length <= 1) onClose();
                              else if (index >= stories.length - 1)
                                setIndex((i) => Math.max(0, i - 1));
                            })
                          }
                          title="Удалить видео"
                          className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 cursor-pointer disabled:opacity-60"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {story.description && (
                  <div className="p-3.5 rounded-xl bg-[#0E0E0E] border border-zinc-800 text-xs sm:text-sm text-zinc-300 whitespace-pre-wrap leading-relaxed">
                    {story.description}
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Up Next Queue (just like YouTube) */}
            <aside className="lg:col-span-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-zinc-200">Далее в ленте</h2>
                <span className="text-xs text-zinc-500 tabular-nums">
                  {otherVideos.length} видео
                </span>
              </div>

              {otherVideos.length === 0 ? (
                <div className="p-4 rounded-xl bg-[#0E0E0E] border border-zinc-800 text-xs text-zinc-400">
                  Других роликов пока нет. Добавьте ещё видео в разделе «Видосы».
                </div>
              ) : (
                <div className="space-y-2.5">
                  {otherVideos.map(({ item, idx, itemYtId }) => {
                    const hasThumbErr = Boolean(thumbErrors[item.id]);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setIndex(idx)}
                        className="w-full p-2 rounded-xl bg-[#0D0D0D] hover:bg-zinc-900 border border-zinc-800/80 flex items-start gap-3 text-left cursor-pointer transition-colors group"
                      >
                        <div className="w-32 aspect-video rounded-lg overflow-hidden bg-black shrink-0 relative flex items-center justify-center border border-zinc-800">
                          {itemYtId && !hasThumbErr ? (
                            <img
                              src={getYouTubeThumbnailUrl(itemYtId)}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setThumbErrors((prev) => ({ ...prev, [item.id]: true }))
                              }
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-black to-[#2e1065] flex items-center justify-center">
                              {itemYtId ? (
                                <Youtube className="w-5 h-5 text-[#A78BFA]" />
                              ) : (
                                <Video className="w-5 h-5 text-[#A78BFA]" />
                              )}
                            </div>
                          )}
                          <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-medium text-[#C084FC]">
                            {itemYtId ? 'YouTube' : 'Сторис'}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1 py-0.5">
                          <div className="text-xs font-semibold text-white line-clamp-2 group-hover:text-[#C084FC] transition-colors">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-zinc-400 truncate mt-1">
                            {item.authorName}
                          </div>
                          <div className="text-[10px] text-zinc-500 truncate">
                            @{item.authorUsername}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </aside>
          </div>
        </div>
      </div>
    );
  }

  // Telegram 9:16 Vertical Stories Viewer (for camera recordings & uploaded video stories)
  return (
    <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex items-center justify-center p-0 sm:p-4 select-none">
      {/* Desktop Prev Button */}
      <button
        type="button"
        onClick={goPrev}
        disabled={index === 0}
        aria-label="Предыдущая история"
        className="hidden sm:flex w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-25 text-white items-center justify-center mr-4 cursor-pointer"
      >
        <ChevronLeft className="w-6 h-6" />
      </button>

      {/* 9:16 Telegram Story Frame */}
      <div className="relative w-full h-full sm:h-[88dvh] sm:max-w-[430px] sm:rounded-3xl bg-black border-0 sm:border sm:border-zinc-800 overflow-hidden flex flex-col justify-between shadow-2xl">
        <video
          key={story.id}
          ref={videoRef}
          src={story.videoUrl}
          autoPlay
          playsInline
          muted={muted}
          onTimeUpdate={() => {
            const el = videoRef.current;
            if (el && el.duration && Number.isFinite(el.duration)) {
              setProgress((el.currentTime / el.duration) * 100);
            }
          }}
          onEnded={goNext}
          className="absolute inset-0 w-full h-full object-contain bg-black"
        />

        {/* Tap Zones */}
        <div className="absolute inset-0 flex z-10">
          <div onClick={goPrev} className="w-1/3 h-full cursor-pointer" />
          <div onClick={togglePlayPause} className="w-1/3 h-full cursor-pointer" />
          <div onClick={goNext} className="w-1/3 h-full cursor-pointer" />
        </div>

        {/* Top Progress Bars + Author Header */}
        <div className="relative z-20 p-3.5 pt-4 bg-gradient-to-b from-black/85 via-black/45 to-transparent space-y-3">
          <div className="flex items-center gap-1">
            {stories.map((s, i) => {
              const fill = i < index ? 100 : i === index ? progress : 0;
              return (
                <div
                  key={s.id}
                  onClick={() => setIndex(i)}
                  className="flex-1 h-1 rounded-full bg-white/25 overflow-hidden cursor-pointer"
                >
                  <div
                    style={{ width: `${Math.min(100, Math.max(0, fill))}%` }}
                    className="h-full bg-[#A78BFA] transition-[width] duration-100"
                  />
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 text-white">
            <div className="flex items-center gap-2.5 min-w-0">
              <Avatar name={story.authorName} color="#7C3AED" size="sm" />
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <span className="text-xs font-semibold truncate">{story.authorName}</span>
                  {story.authorIsPremium && <PremiumBadge size="sm" />}
                </div>
                <div className="text-[11px] text-zinc-300 truncate">@{story.authorUsername}</div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={togglePlayPause}
                aria-label={paused ? 'Продолжить' : 'Пауза'}
                className="p-2 rounded-full hover:bg-white/15 cursor-pointer"
              >
                {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Включить звук' : 'Выключить звук'}
                className="p-2 rounded-full hover:bg-white/15 cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              {canDelete && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() =>
                    void runAction(async () => {
                      await onDelete(story.id);
                      if (stories.length <= 1) onClose();
                      else if (index >= stories.length - 1) setIndex((i) => Math.max(0, i - 1));
                    })
                  }
                  title="Удалить историю"
                  className="p-2 rounded-full hover:bg-white/15 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Закрыть историю"
                className="p-2 rounded-full hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Caption & Actions */}
        <div className="relative z-20 p-4 pt-8 bg-gradient-to-t from-black/90 via-black/55 to-transparent text-white space-y-3">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold">{story.title}</h3>
            {story.description && (
              <p className="text-xs text-zinc-300 line-clamp-2">{story.description}</p>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void runAction(() => onToggleLike(story))}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60 ${
                  isLiked
                    ? 'bg-[#7C3AED] text-white'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
                <span className="tabular-nums">{likeCount}</span>
              </button>

              <button
                type="button"
                disabled={busyAction}
                onClick={() => void runAction(() => onReport(story))}
                title="Пожаловаться на 18+"
                className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Жалоба</span>
              </button>
            </div>

            <div className="flex sm:hidden items-center gap-1.5">
              <button
                type="button"
                onClick={goPrev}
                disabled={index === 0}
                className="p-2 rounded-xl bg-white/15 disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={goNext}
                className="p-2 rounded-xl bg-white/15 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Desktop Next Button */}
      <button
        type="button"
        onClick={goNext}
        aria-label="Следующая история"
        className="hidden sm:flex w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center ml-4 cursor-pointer"
      >
        <ChevronRight className="w-6 h-6" />
      </button>
    </div>
  );
}
