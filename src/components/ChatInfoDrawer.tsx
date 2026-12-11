import { Clock, Lock, Phone, ShieldCheck, Users, Video, X } from 'lucide-react';
import type { CallType, Chat, ChatMember, DecryptedMessage, UserPublicProfile } from '../types/messenger';
import { Avatar } from './Avatar';
import { PremiumBadge } from './PremiumBadge';

interface ChatInfoDrawerProps {
  chat: Chat;
  currentUser: UserPublicProfile;
  peerUser: UserPublicProfile | null;
  members: ChatMember[];
  messages: DecryptedMessage[];
  safetyCode: { hex: string; emojis: string[] } | null;
  onClose: () => void;
  onStartCall: (type: CallType) => void;
  onUpdateTtl: (seconds: number) => Promise<void>;
  onOpenEncryptionModal: () => void;
}

const TTL_OPTIONS = [
  { label: 'Выкл', value: 0 },
  { label: '10 сек', value: 10 },
  { label: '1 мин', value: 60 },
  { label: '1 час', value: 3600 },
  { label: '24 часа', value: 86400 },
];

export function ChatInfoDrawer({
  chat,
  currentUser,
  peerUser,
  members,
  messages,
  safetyCode,
  onClose,
  onStartCall,
  onUpdateTtl,
  onOpenEncryptionModal,
}: ChatInfoDrawerProps) {
  const title =
    chat.type === 'saved'
      ? 'Избранное'
      : chat.type === 'direct' || chat.type === 'secret'
        ? peerUser?.displayName || chat.title
        : chat.title;

  const mediaImages = messages.filter((m) => m.type === 'image' && m.decryptedMediaDataUrl);

  return (
    <aside className="w-full sm:w-[320px] shrink-0 h-full bg-white dark:bg-[#0A0A0A] border-l border-zinc-200 dark:border-zinc-800 flex flex-col overflow-y-auto thin-scrollbar z-20">
      <div className="h-14 px-4 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 shrink-0">
        <span className="text-sm font-semibold custom-font-color">Информация</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть панель"
          className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-5 flex flex-col items-center text-center border-b border-zinc-200 dark:border-zinc-800">
        <Avatar
          name={title}
          color={peerUser?.avatarColor || chat.avatarColor}
          photoURL={peerUser?.photoURL}
          size="xl"
          isOnline={peerUser?.isOnline}
          isSaved={chat.type === 'saved'}
          isGroup={chat.type === 'group'}
          isSecret={chat.type === 'secret'}
        />
        <div className="flex items-center gap-1.5 mt-3">
          <h3 className="text-base font-semibold custom-font-color">{title}</h3>
          {peerUser?.isPremium && <PremiumBadge size="md" />}
        </div>
        {peerUser && (
          <p className="text-xs text-[#7C3AED] dark:text-[#A78BFA] mt-0.5">@{peerUser.username}</p>
        )}
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 max-w-[240px]">
          {peerUser?.bio || chat.description}
        </p>

        {(chat.type === 'direct' || chat.type === 'secret') && peerUser && (
          <div className="flex items-center gap-2 mt-4 w-full">
            <button
              type="button"
              onClick={() => onStartCall('audio')}
              className="flex-1 py-2 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-xs font-medium custom-font-color flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Phone className="w-3.5 h-3.5 text-[#7C3AED]" />
              Позвонить
            </button>
            <button
              type="button"
              onClick={() => onStartCall('video')}
              className="flex-1 py-2 px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-xs font-medium custom-font-color flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Video className="w-3.5 h-3.5 text-[#7C3AED]" />
              Видео
            </button>
          </div>
        )}
      </div>

      {/* Encryption Section */}
      <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold custom-font-color">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>Сквозное шифрование</span>
          </div>
          <button
            type="button"
            onClick={onOpenEncryptionModal}
            className="text-xs font-medium text-[#7C3AED] dark:text-[#A78BFA] hover:underline cursor-pointer"
          >
            Инспектор
          </button>
        </div>

        <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
          {chat.type === 'group'
            ? 'Сообщения шифруются общим 256-битным ключом AES-GCM, переданным участникам через ECDH.'
            : 'Общий ключ вычисляется локально по ECDH P-256 и используется с AES-256-GCM.'}
        </p>

        {safetyCode && (
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-black border border-zinc-200 dark:border-zinc-800 space-y-1.5">
            <div className="text-lg tracking-widest text-center">{safetyCode.emojis.join(' ')}</div>
            <div className="text-[11px] font-mono tabular-nums text-center text-zinc-500 dark:text-zinc-400 break-all">
              {safetyCode.hex}
            </div>
          </div>
        )}
      </div>

      {/* Secret Chat TTL */}
      {chat.type === 'secret' && (
        <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold custom-font-color">
            <Clock className="w-4 h-4 text-[#7C3AED]" />
            <span>Таймер самоуничтожения</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {TTL_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => void onUpdateTtl(opt.value)}
                className={`py-1.5 px-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  chat.ttlSeconds === opt.value
                    ? 'bg-[#7C3AED] text-white'
                    : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Group Members */}
      {chat.type === 'group' && (
        <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold custom-font-color">
            <Users className="w-4 h-4 text-[#7C3AED]" />
            <span>Участники ({members.length})</span>
          </div>
          <div className="space-y-2">
            {members.map((m) => (
              <div key={m.uid} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar name={m.displayName} color={m.avatarColor} size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs font-medium custom-font-color truncate">
                      {m.displayName}
                      {m.uid === currentUser.uid ? ' (Вы)' : ''}
                    </div>
                    <div className="text-[11px] text-zinc-400 truncate">@{m.username}</div>
                  </div>
                </div>
                {m.role === 'owner' && (
                  <span className="text-[11px] text-[#7C3AED] dark:text-[#A78BFA] shrink-0">
                    Создатель
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Shared Photos */}
      <div className="p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold custom-font-color">
          <Lock className="w-3.5 h-3.5 text-zinc-400" />
          <span>Зашифрованные медиа ({mediaImages.length})</span>
        </div>
        {mediaImages.length === 0 ? (
          <p className="text-xs text-zinc-400">В этом чате пока нет изображений.</p>
        ) : (
          <div className="grid grid-cols-3 gap-1.5">
            {mediaImages.slice(0, 9).map((m) => (
              <img
                key={m.id}
                src={m.decryptedMediaDataUrl}
                alt={m.mediaMeta.fileName || 'Медиа'}
                referrerPolicy="no-referrer"
                className="w-full aspect-square rounded-lg object-cover bg-zinc-100 dark:bg-zinc-900"
              />
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
