import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  CheckCheck,
  Clock,
  Copy,
  Download,
  Edit3,
  FileText,
  Info,
  Lock,
  Mic,
  Paperclip,
  Pause,
  Phone,
  Play,
  Reply,
  Send,
  Smile,
  Square,
  Sticker,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import type {
  CallType,
  Chat,
  ChatMember,
  ChatMessage,
  DecryptedMessage,
  UserPublicProfile,
} from '../types/messenger';
import { Avatar } from './Avatar';
import { PremiumBadge } from './PremiumBadge';
import {
  blobToDataUrl,
  compressImageFileToDataUrl,
  fileToDataUrl,
} from '../lib/crypto';
import { getStickerById, STICKER_PACKS, STICKERS } from '../lib/stickers';

interface ChatViewProps {
  chat: Chat;
  currentUser: UserPublicProfile;
  peerUser: UserPublicProfile | null;
  members: ChatMember[];
  messages: DecryptedMessage[];
  hasEncryptionKey: boolean;
  isDark: boolean;
  onBack: () => void;
  onSendText: (text: string, replyTo?: DecryptedMessage) => Promise<void>;
  onSendSticker: (stickerId: string, label: string) => Promise<void>;
  onEditText: (messageId: string, text: string) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onSendMedia: (params: {
    type: 'image' | 'voice' | 'file';
    dataUrl: string;
    caption: string;
    mimeType: string;
    fileName: string;
    fileSize: number;
    durationSec: number;
  }) => Promise<void>;
  onToggleReaction: (message: ChatMessage, emoji: string) => Promise<void>;
  onTypingChange: (isTyping: boolean) => void;
  onStartCall: (callType: CallType) => void;
  onToggleInfoDrawer: () => void;
  onOpenEncryptionModal: (inspectMsg?: DecryptedMessage) => void;
  onOpenMotherModal?: () => void;
}

const QUICK_REACTIONS = ['👍', '❤️', '🔥', '😂', '👏', '🎉'];
const COMPOSER_EMOJIS = ['😊', '😂', '💜', '🔥', '👍', '🎉', '🙏', '🔐', '📞', '✨', '👀', '🚀'];

function formatMsgTime(ts: ChatMessage['createdAt'] | undefined): string {
  if (!ts || typeof ts.toDate !== 'function') return '';
  return ts.toDate().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

function formatDayLabel(ts: ChatMessage['createdAt'] | undefined): string {
  if (!ts || typeof ts.toDate !== 'function') return '';
  const d = ts.toDate();
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((today.getTime() - target.getTime()) / 86400000);
  if (diffDays === 0) return 'Сегодня';
  if (diffDays === 1) return 'Вчера';
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function VoicePlayer({ dataUrl, durationSec }: { dataUrl: string; durationSec: number }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const onTime = () => {
      const total = el.duration && Number.isFinite(el.duration) ? el.duration : durationSec;
      if (total > 0) {
        setProgress(Math.min(100, (el.currentTime / total) * 100));
      }
    };
    const onEnd = () => {
      setPlaying(false);
      setProgress(0);
    };
    el.addEventListener('timeupdate', onTime);
    el.addEventListener('ended', onEnd);
    return () => {
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('ended', onEnd);
    };
  }, [durationSec]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      el.playbackRate = speed;
      setPlaying(true);
      void el.play().catch(() => {
        setPlaying(false);
      });
    }
  };

  const cycleSpeed = () => {
    const next: 1 | 1.5 | 2 = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
    setSpeed(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = next;
    }
  };

  const bars = [35, 65, 90, 50, 75, 40, 85, 60, 45, 95, 55, 70, 40, 80, 50, 65];

  return (
    <div className="flex items-center gap-2.5 min-w-[210px] py-0.5">
      <audio ref={audioRef} src={dataUrl} preload="metadata" />
      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? 'Пауза' : 'Воспроизвести'}
        className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 bg-[#7C3AED] text-white hover:bg-[#6D28D9] transition-colors cursor-pointer"
      >
        {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 translate-x-0.5" />}
      </button>

      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-end gap-0.5 h-5">
          {bars.map((h, i) => {
            const filled = (i / bars.length) * 100 <= progress;
            return (
              <span
                key={i}
                style={{ height: `${h}%` }}
                className={`w-1 rounded-full transition-colors ${
                  filled ? 'bg-[#7C3AED]' : 'bg-zinc-300 dark:bg-zinc-700'
                }`}
              />
            );
          })}
        </div>
        <div className="flex items-center justify-between text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
          <span>{formatDuration(durationSec)}</span>
          <button
            type="button"
            onClick={cycleSpeed}
            className="font-mono text-[10px] px-1 py-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            {speed}x
          </button>
        </div>
      </div>
    </div>
  );
}

export function ChatView({
  chat,
  currentUser,
  peerUser,
  members,
  messages,
  hasEncryptionKey,
  isDark,
  onBack,
  onSendText,
  onSendSticker,
  onEditText,
  onDeleteMessage,
  onSendMedia,
  onToggleReaction,
  onTypingChange,
  onStartCall,
  onToggleInfoDrawer,
  onOpenEncryptionModal,
  onOpenMotherModal,
}: ChatViewProps) {
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<DecryptedMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<DecryptedMessage | null>(null);
  const [pickerMode, setPickerMode] = useState<'closed' | 'emoji' | 'sticker'>('closed');
  const [activeStickerPack, setActiveStickerPack] = useState<string>('cat');
  const [activeActionMsgId, setActiveActionMsgId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);

  const isMotherChat = chat.type === 'bot' && chat.id.startsWith('bot_mother_');

  // Reset composer state cleanly whenever switching chats
  useEffect(() => {
    setDraft('');
    setReplyTo(null);
    setEditingMsg(null);
    setPickerMode('closed');
    setActiveActionMsgId(null);
    setMediaError(null);
    if (textareaRef.current) {
      textareaRef.current.style.height = '42px';
    }
    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const activeRecorder = mediaRecorderRef.current;
    if (activeRecorder && activeRecorder.state !== 'inactive') {
      activeRecorder.onstop = () => {
        activeRecorder.stream.getTracks().forEach((t) => t.stop());
      };
      activeRecorder.stop();
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setRecordSeconds(0);
  }, [chat.id]);

  // Cleanup active timers/recorder on unmount
  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      const activeRecorder = mediaRecorderRef.current;
      if (activeRecorder && activeRecorder.state !== 'inactive') {
        activeRecorder.onstop = () => {
          activeRecorder.stream.getTracks().forEach((t) => t.stop());
        };
        activeRecorder.stop();
      }
    };
  }, []);

  useEffect(() => {
    const hasTtlMsgs = messages.some((m) => m.expiresAtMs > 0);
    if (!hasTtlMsgs) return;
    const interval = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [messages]);

  const visibleMessages = useMemo(() => {
    return messages.filter((m) => m.expiresAtMs === 0 || m.expiresAtMs > nowMs);
  }, [messages, nowMs]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [visibleMessages.length, chat.id]);

  const typingMembers = useMemo(() => {
    const cutoff = nowMs - 5500;
    return members.filter(
      (m) =>
        m.uid !== currentUser.uid &&
        m.typingAt &&
        typeof m.typingAt.toMillis === 'function' &&
        m.typingAt.toMillis() > cutoff,
    );
  }, [members, currentUser.uid, nowMs]);

  const maxPeerReadMs = useMemo(() => {
    let maxMs = 0;
    for (const m of members) {
      if (m.uid === currentUser.uid) continue;
      const ms = m.lastReadAt && typeof m.lastReadAt.toMillis === 'function' ? m.lastReadAt.toMillis() : 0;
      if (ms > maxMs) maxMs = ms;
    }
    return maxMs;
  }, [members, currentUser.uid]);

  const handleDraftChange = (val: string) => {
    setDraft(val);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(120, Math.max(42, textareaRef.current.scrollHeight))}px`;
    }
    onTypingChange(true);
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => {
      onTypingChange(false);
    }, 2500);
  };

  const handleSubmit = async (overrideText?: string) => {
    const text = (overrideText ?? draft).trim();
    if (!text || sending || !hasEncryptionKey) return;
    setSending(true);
    setMediaError(null);
    try {
      onTypingChange(false);
      if (editingMsg && !overrideText) {
        await onEditText(editingMsg.id, text);
        setEditingMsg(null);
      } else {
        await onSendText(text, replyTo ?? undefined);
        setReplyTo(null);
      }
      if (!overrideText) {
        setDraft('');
        if (textareaRef.current) textareaRef.current.style.height = '42px';
      }
      setPickerMode('closed');
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Ошибка отправки сообщения');
    } finally {
      setSending(false);
    }
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !hasEncryptionKey) return;

    setMediaError(null);
    setSending(true);
    try {
      if (file.type.startsWith('image/')) {
        const dataUrl = await compressImageFileToDataUrl(file);
        await onSendMedia({
          type: 'image',
          dataUrl,
          caption: draft.trim(),
          mimeType: 'image/jpeg',
          fileName: file.name,
          fileSize: dataUrl.length,
          durationSec: 0,
        });
        setDraft('');
        if (textareaRef.current) textareaRef.current.style.height = '42px';
      } else {
        const dataUrl = await fileToDataUrl(file);
        await onSendMedia({
          type: 'file',
          dataUrl,
          caption: file.name,
          mimeType: file.type || 'application/octet-stream',
          fileName: file.name,
          fileSize: file.size,
          durationSec: 0,
        });
      }
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Не удалось обработать файл');
    } finally {
      setSending(false);
    }
  };

  const startVoiceRecording = async () => {
    setMediaError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMediaError('Запись голосовых сообщений не поддерживается в этом браузере');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorderOptions = MediaRecorder.isTypeSupported('audio/webm')
        ? { mimeType: 'audio/webm' }
        : undefined;
      const recorder = recorderOptions
        ? new MediaRecorder(stream, recorderOptions)
        : new MediaRecorder(stream);
      recordedChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      recordStartRef.current = Date.now();
      setRecordSeconds(0);
      setIsRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds(Math.floor((Date.now() - recordStartRef.current) / 1000));
      }, 400);
    } catch {
      setMediaError('Нет доступа к микрофону для записи голосового сообщения');
    }
  };

  const stopVoiceRecording = (shouldSend: boolean) => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    if (!recorder) {
      setIsRecording(false);
      return;
    }
    const elapsed = Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000));

    recorder.onstop = async () => {
      recorder.stream.getTracks().forEach((t) => t.stop());
      if (!shouldSend) return;
      const blob = new Blob(recordedChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
      if (blob.size > 260000) {
        setMediaError('Голосовое сообщение слишком длинное (>260 КБ)');
        return;
      }
      setSending(true);
      try {
        const dataUrl = await blobToDataUrl(blob);
        await onSendMedia({
          type: 'voice',
          dataUrl,
          caption: 'Голосовое сообщение',
          mimeType: blob.type,
          fileName: `voice_${Date.now()}.webm`,
          fileSize: blob.size,
          durationSec: elapsed,
        });
      } catch (err) {
        setMediaError(err instanceof Error ? err.message : 'Ошибка отправки голосового');
      } finally {
        setSending(false);
      }
    };

    recorder.stop();
    setIsRecording(false);
  };

  const headerTitle =
    chat.type === 'saved'
      ? 'Избранное'
      : chat.type === 'direct' || chat.type === 'secret'
        ? peerUser?.displayName || chat.title
        : chat.title;

  const headerSubtitle = useMemo(() => {
    if (typingMembers.length > 0) {
      return chat.type === 'group'
        ? `${typingMembers[0].displayName} печатает...`
        : 'печатает...';
    }
    if (chat.type === 'bot') {
      return isMotherChat ? 'BotFather · Официальный бот' : 'Бот · E2EE';
    }
    if (chat.type === 'saved') {
      return `@${currentUser.username} · Личные заметки · E2EE`;
    }
    if (chat.type === 'group') return `${chat.participantIds.length} участников · E2EE`;
    const uname = peerUser?.usernameLower || peerUser?.username;
    const prefix = uname ? `@${uname} · ` : '';
    if (peerUser?.isOnline) return `${prefix}в сети`;
    if (peerUser?.lastSeen && typeof peerUser.lastSeen.toDate === 'function') {
      return `${prefix}был(а) в ${peerUser.lastSeen.toDate().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`;
    }
    return `${prefix}был(а) недавно`;
  }, [typingMembers, chat, peerUser, isMotherChat, currentUser.username]);

  const canCall = (chat.type === 'direct' || chat.type === 'secret') && Boolean(peerUser);
  const currentPack = STICKER_PACKS.find((p) => p.id === activeStickerPack) ?? STICKER_PACKS[0];
  const packStickers = STICKERS.filter((s) => s.packId === currentPack.id);

  return (
    <section className="flex-1 h-full flex flex-col min-w-0 relative bg-white dark:bg-black">
      {/* Chat Header */}
      <header className="h-14 px-3 sm:px-4 flex items-center justify-between gap-3 bg-white dark:bg-[#0A0A0A] border-b border-zinc-200 dark:border-zinc-800 shrink-0 z-10">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Назад к списку чатов"
            className="md:hidden min-h-[40px] min-w-[40px] -ml-1 rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onToggleInfoDrawer}
            className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
          >
            {chat.type === 'bot' ? (
              <div className="w-9 h-9 rounded-full bg-[#7C3AED] text-white flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4" />
              </div>
            ) : (
              <Avatar
                name={headerTitle}
                color={peerUser?.avatarColor || chat.avatarColor}
                photoURL={peerUser?.photoURL}
                size="sm"
                isOnline={peerUser?.isOnline}
                isSaved={chat.type === 'saved'}
                isGroup={chat.type === 'group'}
                isSecret={chat.type === 'secret'}
              />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-semibold custom-font-color truncate">{headerTitle}</h2>
                {peerUser?.isPremium && <PremiumBadge size="sm" />}
                {chat.ttlSeconds > 0 && (
                  <span
                    title="Включено автоудаление"
                    className="inline-flex items-center gap-0.5 text-[11px] font-mono text-emerald-500 shrink-0"
                  >
                    <Clock className="w-3 h-3" />
                    {chat.ttlSeconds}с
                  </span>
                )}
              </div>
              <p className="text-xs truncate text-zinc-500 dark:text-zinc-400">{headerSubtitle}</p>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {isMotherChat && onOpenMotherModal && (
            <button
              type="button"
              onClick={onOpenMotherModal}
              className="min-h-[36px] px-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Bot className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Конструктор</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenEncryptionModal()}
            title="Проверить шифрование (E2EE)"
            aria-label="Проверить шифрование"
            className="min-h-[40px] px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Lock className="w-4 h-4" />
            <span className="hidden sm:inline">E2EE</span>
          </button>

          {canCall && (
            <>
              <button
                type="button"
                onClick={() => onStartCall('audio')}
                title="Аудиозвонок"
                aria-label="Аудиозвонок"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
              >
                <Phone className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onStartCall('video')}
                title="Видеозвонок"
                aria-label="Видеозвонок"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
              >
                <Video className="w-4 h-4" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onToggleInfoDrawer}
            title="Информация о чате"
            aria-label="Информация о чате"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
          >
            <Info className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Message Stream */}
      <div
        className={`flex-1 overflow-y-auto thin-scrollbar px-3 sm:px-6 py-4 space-y-2 ${
          isDark ? 'chat-wallpaper-dark' : 'chat-wallpaper-light'
        }`}
        onClick={() => {
          setPickerMode('closed');
          setActiveActionMsgId(null);
        }}
      >
        {!hasEncryptionKey && (
          <div className="max-w-md mx-auto my-4 p-3.5 rounded-xl bg-white dark:bg-[#111111] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-300 text-center">
            Ключ шифрования этого чата ещё синхронизируется или отсутствует локально.
          </div>
        )}

        {visibleMessages.map((msg, idx) => {
          const prev = visibleMessages[idx - 1];
          const dayLabel = formatDayLabel(msg.createdAt);
          const prevDayLabel = prev ? formatDayLabel(prev.createdAt) : '';
          const showDay = dayLabel && dayLabel !== prevDayLabel;
          const isMine = msg.senderId === currentUser.uid && !msg.isFromBot;
          const msgMs =
            msg.createdAt && typeof msg.createdAt.toMillis === 'function' ? msg.createdAt.toMillis() : 0;
          const isRead = isMine && maxPeerReadMs > 0 && msgMs > 0 && maxPeerReadMs >= msgMs;
          const stickerObj = msg.type === 'sticker' && msg.decryptedStickerId
            ? getStickerById(msg.decryptedStickerId)
            : undefined;

          const reactionCounts = Object.values(msg.reactions || {}).reduce<Record<string, number>>(
            (acc, emoji) => {
              acc[emoji] = (acc[emoji] || 0) + 1;
              return acc;
            },
            {},
          );

          return (
            <div key={msg.id} className="space-y-2">
              {showDay && (
                <div className="flex justify-center my-2">
                  <span className="px-3 py-1 rounded-full text-[11px] font-medium bg-black/70 dark:bg-white/15 text-white">
                    {dayLabel}
                  </span>
                </div>
              )}

              {msg.type === 'system' || msg.type === 'call' ? (
                <div className="flex justify-center my-1.5">
                  <button
                    type="button"
                    onClick={() => onOpenEncryptionModal(msg)}
                    className="px-3 py-1.5 rounded-xl text-xs bg-white dark:bg-[#111111] custom-font-color border border-zinc-200 dark:border-zinc-800 flex items-center gap-1.5 cursor-pointer"
                  >
                    {msg.type === 'call' ? (
                      <Phone className="w-3.5 h-3.5 text-[#7C3AED]" />
                    ) : (
                      <Lock className="w-3 h-3 text-emerald-500" />
                    )}
                    <span>{msg.decryptedText}</span>
                  </button>
                </div>
              ) : (
                <div
                  className={`flex flex-col ${isMine ? 'items-end' : 'items-start'} group`}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="relative max-w-[84%] sm:max-w-[70%]">
                    {/* Action Bar */}
                    <div
                      className={`absolute -top-9 ${
                        isMine ? 'right-0' : 'left-0'
                      } z-20 flex items-center gap-0.5 px-1.5 py-1 rounded-xl bg-white dark:bg-[#141414] border border-zinc-200 dark:border-zinc-800 shadow-md transition-opacity ${
                        activeActionMsgId === msg.id
                          ? 'opacity-100 pointer-events-auto'
                          : 'opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto'
                      }`}
                    >
                      {QUICK_REACTIONS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            void onToggleReaction(msg, emoji);
                            setActiveActionMsgId(null);
                          }}
                          className="w-7 h-7 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-sm flex items-center justify-center cursor-pointer"
                        >
                          {emoji}
                        </button>
                      ))}
                      <span className="w-px h-4 bg-zinc-200 dark:bg-zinc-700 mx-0.5" />
                      <button
                        type="button"
                        title="Ответить"
                        onClick={() => {
                          setReplyTo(msg);
                          setEditingMsg(null);
                          setActiveActionMsgId(null);
                        }}
                        className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <Reply className="w-3.5 h-3.5" />
                      </button>
                      {isMine && msg.type === 'text' && !msg.decryptionError && (
                        <button
                          type="button"
                          title="Редактировать"
                          onClick={() => {
                            setEditingMsg(msg);
                            setReplyTo(null);
                            setDraft(msg.decryptedText);
                            setActiveActionMsgId(null);
                          }}
                          className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {isMine && (
                        <button
                          type="button"
                          title="Удалить"
                          onClick={() => {
                            void onDeleteMessage(msg.id);
                            setActiveActionMsgId(null);
                          }}
                          className="p-1.5 rounded-lg text-zinc-500 hover:text-black dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {msg.decryptedText && !msg.decryptionError && (
                        <button
                          type="button"
                          title="Копировать текст"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(msg.decryptedText);
                              setCopiedMsgId(msg.id);
                              setTimeout(() => setCopiedMsgId(null), 1400);
                            } catch {
                              setMediaError('Не удалось скопировать в буфер обмена');
                            } finally {
                              setActiveActionMsgId(null);
                            }
                          }}
                          className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                          {copiedMsgId === msg.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        title="Показать шифротекст"
                        onClick={() => {
                          onOpenEncryptionModal(msg);
                          setActiveActionMsgId(null);
                        }}
                        className="p-1.5 rounded-lg text-emerald-500 hover:bg-emerald-500/10 cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Sticker or Message Bubble */}
                    {msg.type === 'sticker' && stickerObj ? (
                      <div
                        onClick={() =>
                          setActiveActionMsgId((prevId) => (prevId === msg.id ? null : msg.id))
                        }
                        className="p-1 cursor-pointer select-none"
                      >
                        {stickerObj.render(124)}
                        <div className="flex items-center justify-end gap-1 mt-0.5 text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
                          <span>{formatMsgTime(msg.createdAt)}</span>
                          {isMine &&
                            (isRead ? (
                              <CheckCheck className="w-3.5 h-3.5 text-[#7C3AED]" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            ))}
                        </div>
                      </div>
                    ) : (
                      <div
                        onClick={() =>
                          setActiveActionMsgId((prevId) => (prevId === msg.id ? null : msg.id))
                        }
                        className={`rounded-2xl px-3.5 py-2 border cursor-pointer ${
                          isMine
                            ? 'bg-violet-50 dark:bg-[#171126] border-violet-200 dark:border-violet-900/70 rounded-br-sm'
                            : 'bg-white dark:bg-[#111111] border-zinc-200 dark:border-zinc-800 rounded-bl-sm'
                        }`}
                      >
                        {(msg.isFromBot || (!isMine && chat.type === 'group')) && (
                          <div className="text-xs font-semibold text-[#7C3AED] dark:text-[#A78BFA] mb-0.5 flex items-center gap-1.5">
                            <span>{msg.senderName}</span>
                            {!msg.isFromBot && (() => {
                              const senderMember = members.find((m) => m.uid === msg.senderId);
                              return senderMember?.username ? (
                                <span className="text-[11px] font-normal text-zinc-400">
                                  @{senderMember.username}
                                </span>
                              ) : null;
                            })()}
                          </div>
                        )}

                        {msg.replyToId && (
                          <div className="mb-1.5 px-2.5 py-1 rounded-lg bg-black/5 dark:bg-white/5 text-xs">
                            <div className="font-semibold text-[#7C3AED] dark:text-[#A78BFA] truncate">
                              {msg.replyToSender}
                            </div>
                            <div className="text-zinc-600 dark:text-zinc-400 truncate">
                              {msg.decryptedReplyText || 'Зашифрованный ответ'}
                            </div>
                          </div>
                        )}

                        {msg.type === 'image' && msg.decryptedMediaDataUrl && (
                          <div className="mb-1.5">
                            <img
                              src={msg.decryptedMediaDataUrl}
                              alt={msg.mediaMeta.fileName || 'Фотография'}
                              referrerPolicy="no-referrer"
                              onClick={(e) => {
                                e.stopPropagation();
                                setLightboxImage(msg.decryptedMediaDataUrl || null);
                              }}
                              className="max-h-72 rounded-xl object-cover cursor-zoom-in"
                            />
                          </div>
                        )}

                        {msg.type === 'voice' && msg.decryptedMediaDataUrl && (
                          <VoicePlayer
                            dataUrl={msg.decryptedMediaDataUrl}
                            durationSec={msg.mediaMeta.durationSec}
                          />
                        )}

                        {msg.type === 'file' && msg.decryptedMediaDataUrl && (
                          <a
                            href={msg.decryptedMediaDataUrl}
                            download={msg.mediaMeta.fileName || 'file'}
                            onClick={(e) => e.stopPropagation()}
                            className="flex items-center gap-2.5 p-2 rounded-xl bg-black/5 dark:bg-white/5 hover:bg-black/10 transition-colors mb-1"
                          >
                            <div className="w-9 h-9 rounded-lg bg-[#7C3AED] text-white flex items-center justify-center shrink-0">
                              <FileText className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold custom-font-color truncate">
                                {msg.mediaMeta.fileName || 'Файл'}
                              </div>
                              <div className="text-[11px] tabular-nums text-zinc-500">
                                {Math.max(1, Math.round(msg.mediaMeta.fileSize / 1024))} КБ
                              </div>
                            </div>
                            <Download className="w-4 h-4 shrink-0 text-zinc-500" />
                          </a>
                        )}

                        {msg.type !== 'voice' && msg.type !== 'file' && msg.decryptedText && (
                          <p
                            className={`text-sm leading-relaxed whitespace-pre-wrap break-words ${
                              msg.decryptionError
                                ? 'text-zinc-500 text-xs italic'
                                : 'custom-font-color'
                            }`}
                          >
                            {msg.decryptedText}
                          </p>
                        )}

                        {Object.keys(reactionCounts).length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            {Object.entries(reactionCounts).map(([emoji, count]) => {
                              const selectedByMe = msg.reactions[currentUser.uid] === emoji;
                              return (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void onToggleReaction(msg, emoji);
                                  }}
                                  className={`px-1.5 py-0.5 rounded-lg text-xs inline-flex items-center gap-1 cursor-pointer transition-colors ${
                                    selectedByMe
                                      ? 'bg-[#7C3AED] text-white'
                                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200'
                                  }`}
                                >
                                  <span>{emoji}</span>
                                  <span className="tabular-nums text-[11px]">{count}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        <div className="flex items-center justify-end gap-1 mt-0.5 text-[10px] tabular-nums text-zinc-400">
                          {msg.expiresAtMs > 0 && (
                            <span className="text-emerald-500 mr-1">
                              {Math.max(0, Math.ceil((msg.expiresAtMs - nowMs) / 1000))}с
                            </span>
                          )}
                          {msg.edited && <span>изм.</span>}
                          <span>{formatMsgTime(msg.createdAt)}</span>
                          {isMine &&
                            (isRead ? (
                              <CheckCheck className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#A78BFA]" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* @Mother BotFather Quick Command Chips */}
      {isMotherChat && (
        <div className="px-3 sm:px-4 py-2 bg-white dark:bg-[#0A0A0A] border-t border-zinc-200 dark:border-zinc-800 flex items-center gap-2 overflow-x-auto thin-scrollbar shrink-0">
          <span className="text-[11px] text-zinc-400 shrink-0">Команды @Mother:</span>
          {['/newbot', '/mybots', '/help'].map((cmd) => (
            <button
              key={cmd}
              type="button"
              onClick={() => void handleSubmit(cmd)}
              className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 font-mono text-xs custom-font-color cursor-pointer whitespace-nowrap shrink-0"
            >
              {cmd}
            </button>
          ))}
        </div>
      )}

      {/* Composer */}
      <footer className="bg-white dark:bg-[#0A0A0A] border-t border-zinc-200 dark:border-zinc-800 p-2.5 sm:px-4 shrink-0 relative">
        {mediaError && (
          <div className="mb-2 px-3 py-1.5 rounded-lg bg-zinc-900 text-white border border-violet-500/40 text-xs flex items-center justify-between gap-2">
            <span>{mediaError}</span>
            <button type="button" onClick={() => setMediaError(null)} className="p-0.5 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {(replyTo || editingMsg) && (
          <div className="mb-2 px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold custom-font-color">
                {editingMsg ? 'Редактирование сообщения' : `Ответ для ${replyTo?.senderName}`}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                {editingMsg ? editingMsg.decryptedText : replyTo?.decryptedText}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setReplyTo(null);
                setEditingMsg(null);
                if (editingMsg) setDraft('');
              }}
              className="p-1 text-zinc-400 hover:text-black dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Emoji & Stickers Popover */}
        {pickerMode !== 'closed' && (
          <div className="absolute bottom-16 right-4 z-30 w-80 rounded-2xl bg-white dark:bg-[#0D0D0D] border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden">
            <div className="grid grid-cols-2 gap-1 p-1.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-black">
              <button
                type="button"
                onClick={() => setPickerMode('emoji')}
                className={`py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  pickerMode === 'emoji'
                    ? 'bg-white dark:bg-zinc-900 custom-font-color shadow-xs'
                    : 'text-zinc-500'
                }`}
              >
                Эмодзи
              </button>
              <button
                type="button"
                onClick={() => setPickerMode('sticker')}
                className={`py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  pickerMode === 'sticker'
                    ? 'bg-white dark:bg-zinc-900 custom-font-color shadow-xs'
                    : 'text-zinc-500'
                }`}
              >
                Стикеры
              </button>
            </div>

            {pickerMode === 'emoji' ? (
              <div className="p-2.5 grid grid-cols-6 gap-1">
                {COMPOSER_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setDraft((d) => `${d}${emoji}`)}
                    className="w-10 h-10 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xl flex items-center justify-center cursor-pointer"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            ) : (
              <div className="p-2.5 space-y-2.5">
                <div className="flex gap-1 overflow-x-auto pb-1">
                  {STICKER_PACKS.map((pack) => (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={() => setActiveStickerPack(pack.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1 ${
                        activeStickerPack === pack.id
                          ? 'bg-[#7C3AED] text-white'
                          : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      <span>{pack.title}</span>
                      {pack.premiumOnly && !currentUser.isPremium && <Lock className="w-3 h-3" />}
                    </button>
                  ))}
                </div>

                {currentPack.premiumOnly && !currentUser.isPremium ? (
                  <div className="py-6 px-3 text-center space-y-1.5">
                    <p className="text-xs font-semibold custom-font-color">
                      Набор «{currentPack.title}» доступен с Gramline Premium
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Статус Premium может выдать только администратор приложения.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2 max-h-56 overflow-y-auto thin-scrollbar">
                    {packStickers.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        disabled={!hasEncryptionKey || sending}
                        onClick={async () => {
                          setPickerMode('closed');
                          await onSendSticker(st.id, st.label);
                        }}
                        className="p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-900 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors"
                      >
                        {st.render(80)}
                        <span className="text-[11px] text-zinc-500">{st.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {isRecording ? (
          <div className="flex items-center justify-between gap-3 h-11 px-2">
            <button
              type="button"
              onClick={() => stopVoiceRecording(false)}
              className="min-h-[40px] px-3 rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Отмена
            </button>

            <div className="flex items-center gap-2 text-sm font-mono tabular-nums custom-font-color">
              <span className="w-2.5 h-2.5 rounded-full bg-[#7C3AED] animate-pulse" />
              <span>Запись {formatDuration(recordSeconds)}</span>
            </div>

            <button
              type="button"
              onClick={() => stopVoiceRecording(true)}
              className="min-h-[40px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Отправить
            </button>
          </div>
        ) : (
          <div className="flex items-end gap-1.5 sm:gap-2">
            <input ref={fileInputRef} type="file" onChange={handleFilePick} className="hidden" />
            <button
              type="button"
              disabled={!hasEncryptionKey || sending}
              onClick={() => fileInputRef.current?.click()}
              title="Прикрепить фото или файл"
              aria-label="Прикрепить файл"
              className="min-h-[42px] min-w-[40px] rounded-xl flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer shrink-0"
            >
              <Paperclip className="w-5 h-5" />
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              value={draft}
              onChange={(e) => handleDraftChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSubmit();
                }
              }}
              placeholder={
                hasEncryptionKey
                  ? isMotherChat
                    ? 'Введите команду (/newbot, /mybots)...'
                    : 'Написать зашифрованное сообщение...'
                  : 'Ожидание ключа шифрования...'
              }
              disabled={!hasEncryptionKey}
              className="flex-1 max-h-[120px] min-h-[42px] py-2.5 px-3.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm custom-font-color placeholder:text-zinc-400 resize-none focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/40"
            />

            <button
              type="button"
              onClick={() => setPickerMode((m) => (m === 'sticker' ? 'closed' : 'sticker'))}
              title="Стикеры"
              aria-label="Стикеры"
              className={`min-h-[42px] min-w-[40px] rounded-xl flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                pickerMode === 'sticker'
                  ? 'bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#A78BFA]'
                  : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'
              }`}
            >
              <Sticker className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setPickerMode((m) => (m === 'emoji' ? 'closed' : 'emoji'))}
              title="Эмодзи"
              aria-label="Эмодзи"
              className={`min-h-[42px] min-w-[40px] rounded-xl flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                pickerMode === 'emoji'
                  ? 'bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#A78BFA]'
                  : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'
              }`}
            >
              <Smile className="w-5 h-5" />
            </button>

            {draft.trim() ? (
              <button
                type="button"
                disabled={sending || !hasEncryptionKey}
                onClick={() => void handleSubmit()}
                aria-label="Отправить"
                className="min-h-[42px] min-w-[42px] rounded-xl flex items-center justify-center bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white transition-colors cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={sending || !hasEncryptionKey}
                onClick={() => void startVoiceRecording()}
                title="Записать голосовое сообщение"
                aria-label="Голосовое сообщение"
                className="min-h-[42px] min-w-[42px] rounded-xl flex items-center justify-center text-[#7C3AED] dark:text-[#A78BFA] hover:bg-[#7C3AED]/10 transition-colors cursor-pointer shrink-0"
              >
                <Mic className="w-5 h-5" />
              </button>
            )}
          </div>
        )}
      </footer>

      {/* Image Lightbox */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            aria-label="Закрыть просмотр"
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxImage}
            alt="Просмотр"
            className="max-w-full max-h-[90vh] rounded-xl object-contain"
          />
        </div>
      )}
    </section>
  );
}
