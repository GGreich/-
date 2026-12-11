import { useEffect, useState } from 'react';
import { Bot, Check, Copy, KeyRound, MessageSquare, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import {
  createBotInRegistry,
  deleteBotById,
  fetchMyBots,
  regenerateBotToken,
  updateBotDetails,
} from '../lib/messengerService';
import type { CreatedBot } from '../types/messenger';

interface MotherBotModalProps {
  ownerUid: string;
  onClose: () => void;
  onOpenBotChat: (bot: CreatedBot) => Promise<void>;
}

export function MotherBotModal({ ownerUid, onClose, onOpenBotChat }: MotherBotModalProps) {
  const [bots, setBots] = useState<CreatedBot[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [description, setDescription] = useState('');
  const [greeting, setGreeting] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingBot, setEditingBot] = useState<CreatedBot | null>(null);

  const loadBots = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchMyBots(ownerUid);
      setBots(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить список ботов');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBots();
  }, [ownerUid]);

  const handleCreate = async () => {
    if (!name.trim() || !username.trim()) {
      setError('Укажите название и @username_bot');
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const created = await createBotInRegistry(ownerUid, {
        name,
        username,
        description,
        greeting,
      });
      setBots((prev) => [created, ...prev]);
      setName('');
      setUsername('');
      setDescription('');
      setGreeting('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать бота');
    } finally {
      setCreating(false);
    }
  };

  const handleRegenerate = async (botId: string) => {
    setError(null);
    try {
      const token = await regenerateBotToken(botId);
      setBots((prev) => prev.map((b) => (b.id === botId ? { ...b, token } : b)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось перевыпустить токен');
    }
  };

  const handleDelete = async (botId: string) => {
    setError(null);
    try {
      await deleteBotById(botId);
      setBots((prev) => prev.filter((b) => b.id !== botId));
      if (editingBot?.id === botId) setEditingBot(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось удалить бота');
    }
  };

  const handleCopyToken = async (bot: CreatedBot) => {
    setError(null);
    try {
      await navigator.clipboard.writeText(bot.token);
      setCopiedId(bot.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setError('Не удалось скопировать токен');
    }
  };

  const handleSaveEdit = async () => {
    if (!editingBot) return;
    if (!editingBot.name.trim()) {
      setError('Имя бота не может быть пустым');
      return;
    }
    setError(null);
    try {
      await updateBotDetails(editingBot.id, {
        name: editingBot.name,
        description: editingBot.description,
        greeting: editingBot.greeting,
        commands: editingBot.commands,
      });
      setBots((prev) =>
        prev.map((b) =>
          b.id === editingBot.id
            ? {
                ...editingBot,
                name: editingBot.name.trim().slice(0, 64),
                description: editingBot.description.trim().slice(0, 250),
                greeting: editingBot.greeting.trim().slice(0, 400),
              }
            : b,
        ),
      );
      setEditingBot(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить настройки бота');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-white dark:bg-[#0D0D0D] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#7C3AED] text-white flex items-center justify-center">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold">@Mother — Конструктор ботов</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Создание ботов, выпуск API-токенов и настройка команд
              </p>
            </div>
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

        <div className="flex-1 overflow-y-auto thin-scrollbar p-5 space-y-6">
          {/* Create Bot Form */}
          <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-3 bg-zinc-50 dark:bg-black">
            <div className="text-xs font-semibold custom-font-color flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" />
              Новый бот (/newbot)
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Имя бота (напр. Helper)"
                maxLength={64}
                className="h-10 px-3 rounded-xl bg-white dark:bg-[#141414] border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/50"
              />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Username (напр. helper_bot)"
                maxLength={32}
                className="h-10 px-3 rounded-xl bg-white dark:bg-[#141414] border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/50"
              />
            </div>

            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Описание возможностей бота"
              maxLength={250}
              className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#141414] border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/50"
            />

            <input
              type="text"
              value={greeting}
              onChange={(e) => setGreeting(e.target.value)}
              placeholder="Приветствие на команду /start"
              maxLength={400}
              className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#141414] border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/50"
            />

            {error && <p className="text-xs text-[#7C3AED] font-medium">{error}</p>}

            <button
              type="button"
              disabled={creating}
              onClick={() => void handleCreate()}
              className="px-4 py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
            >
              {creating ? 'Создание...' : 'Создать бота и выдать токен'}
            </button>
          </div>

          {/* My Bots List */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Мои боты ({bots.length})
            </h4>

            {loading ? (
              <p className="text-xs text-zinc-400">Загрузка ботов...</p>
            ) : bots.length === 0 ? (
              <p className="text-xs text-zinc-400">
                Вы ещё не создали ни одного бота. Используйте форму выше или команду /newbot в чате @Mother.
              </p>
            ) : (
              bots.map((bot) => (
                <div
                  key={bot.id}
                  className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111111] space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold custom-font-color">{bot.name}</div>
                      <div className="text-xs text-zinc-400">@{bot.username}</div>
                      {bot.description && (
                        <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1">
                          {bot.description}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          await onOpenBotChat(bot);
                          onClose();
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Открыть
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingBot(bot)}
                        className="px-2.5 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-medium cursor-pointer"
                      >
                        Настроить
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(bot.id)}
                        title="Удалить бота"
                        className="p-1.5 rounded-xl text-zinc-400 hover:text-black dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-black border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <KeyRound className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                      <span className="font-mono text-[11px] text-zinc-600 dark:text-zinc-300 truncate">
                        {bot.token}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCopyToken(bot)}
                        className="p-1.5 rounded-lg hover:bg-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
                        title="Копировать токен"
                      >
                        {copiedId === bot.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRegenerate(bot.id)}
                        className="p-1.5 rounded-lg hover:bg-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
                        title="Перевыпустить токен"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {editingBot && (
            <div className="p-4 rounded-2xl border border-[#7C3AED]/40 bg-zinc-50 dark:bg-black space-y-3">
              <div className="text-xs font-semibold custom-font-color">
                Редактирование @{editingBot.username}
              </div>
              <input
                type="text"
                value={editingBot.name}
                onChange={(e) => setEditingBot({ ...editingBot, name: e.target.value })}
                placeholder="Имя бота"
                maxLength={64}
                className="w-full h-9 px-3 rounded-xl bg-white dark:bg-[#141414] border border-zinc-200 dark:border-zinc-800 text-xs"
              />
              <input
                type="text"
                value={editingBot.description}
                onChange={(e) => setEditingBot({ ...editingBot, description: e.target.value })}
                placeholder="Описание бота"
                maxLength={250}
                className="w-full h-9 px-3 rounded-xl bg-white dark:bg-[#141414] border border-zinc-200 dark:border-zinc-800 text-xs"
              />
              <input
                type="text"
                value={editingBot.greeting}
                onChange={(e) => setEditingBot({ ...editingBot, greeting: e.target.value })}
                placeholder="Ответ на /start"
                maxLength={400}
                className="w-full h-9 px-3 rounded-xl bg-white dark:bg-[#141414] border border-zinc-200 dark:border-zinc-800 text-xs"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingBot(null)}
                  className="px-3 py-1.5 rounded-xl bg-zinc-200 dark:bg-zinc-800 text-xs cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveEdit()}
                  className="px-3 py-1.5 rounded-xl bg-[#7C3AED] text-white text-xs font-semibold cursor-pointer"
                >
                  Сохранить
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
