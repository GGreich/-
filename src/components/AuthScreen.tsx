import { useState } from 'react';
import { Lock, Moon, PhoneCall, ShieldCheck, Sun, UserPlus, Video } from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import { SuperNovaLogo, SuperNovaTitle } from './BrandMark';

interface AuthScreenProps {
  isDark: boolean;
  onToggleTheme: () => void;
}

export const PENDING_REG_STORAGE_KEY = 'gramline_pending_registration';

function GoogleLogo({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.88z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.01c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.1A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.28A7.22 7.22 0 0 1 4.9 12c0-.79.14-1.56.38-2.28V6.62H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.99-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l3.99 3.1c.95-2.85 3.6-4.97 6.72-4.97z"
      />
    </svg>
  );
}

export function AuthScreen({ isDark, onToggleTheme }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [customName, setCustomName] = useState('');
  const [customUsername, setCustomUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleAuth = async () => {
    setLoading(true);
    setError(null);

    if (mode === 'register') {
      const cleanedUser = customUsername
        .trim()
        .replace(/^@/, '')
        .replace(/[^a-zA-Z0-9_]/g, '')
        .slice(0, 32);
      if (customUsername.trim() && cleanedUser.length < 3) {
        setError('Username должен содержать минимум 3 латинских символа или цифры.');
        setLoading(false);
        return;
      }
      sessionStorage.setItem(
        PENDING_REG_STORAGE_KEY,
        JSON.stringify({
          displayName: customName.trim().slice(0, 80),
          username: cleanedUser,
        }),
      );
    } else {
      sessionStorage.removeItem(PENDING_REG_STORAGE_KEY);
    }

    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      sessionStorage.removeItem(PENDING_REG_STORAGE_KEY);
      const msg = err instanceof Error ? err.message : 'Не удалось выполнить вход';
      if (msg.includes('popup-closed-by-user') || msg.includes('cancelled-popup-request')) {
        setError('Окно Google было закрыто. Нажмите кнопку ещё раз для продолжения.');
      } else if (msg.includes('popup-blocked')) {
        setError('Браузер заблокировал всплывающее окно Google. Разрешите всплывающие окна для сайта.');
      } else if (msg.includes('unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setError(
          `Домен ${host || 'сайта'} не добавлен в Firebase Console → Authentication → Settings → Authorized domains.`,
        );
      } else if (msg.includes('network-request-failed')) {
        setError('Ошибка сети при подключении к Google. Проверьте интернет-соединение.');
      } else {
        setError('Ошибка авторизации через Google. Попробуйте выбрать другой аккаунт.');
      }
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-black text-black dark:text-white">
      <header className="flex items-center justify-between gap-8 px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0A0A0A]">
        <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
          <SuperNovaLogo size="md" />
          <SuperNovaTitle size="md" />
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="Переключить тему"
          className="min-h-[40px] min-w-[40px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors flex items-center gap-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          <span>{isDark ? 'Дневная (белая)' : 'Ночная (чёрная)'}</span>
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <SuperNovaLogo size="lg" />
                <div>
                  <SuperNovaTitle size="lg" />
                  <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Сквозное шифрование · WebRTC · Сторис · YouTube · @Mother
                  </p>
                </div>
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight custom-font-color leading-tight [text-wrap:balance]">
                Защищённый мессенджер нового поколения
              </h1>
              <p className="text-base text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
                Общайтесь в зашифрованных чатах, отправляйте стикеры и голосовые сообщения,
                публикуйте видео-истории и смотрите YouTube онлайн, звоните по WebRTC и создавайте
                ботов через @Mother.
              </p>
            </div>

            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border-y border-zinc-200 dark:border-zinc-800">
              <div className="py-3.5 flex items-start gap-3.5">
                <Lock className="w-5 h-5 text-[#7C3AED] dark:text-[#A78BFA] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold custom-font-color">
                    Сквозное шифрование ECDH P-256 и AES-256-GCM
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Личные, групповые и секретные чаты с таймером автоудаления сообщений.
                  </p>
                </div>
              </div>

              <div className="py-3.5 flex items-start gap-3.5">
                <PhoneCall className="w-5 h-5 text-[#7C3AED] dark:text-[#A78BFA] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold custom-font-color">
                    Аудио- и видеозвонки WebRTC + демонстрация экрана
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Прямое P2P-соединение с шифрованием DTLS-SRTP и контрольным кодом.
                  </p>
                </div>
              </div>

              <div className="py-3.5 flex items-start gap-3.5">
                <Video className="w-5 h-5 text-[#7C3AED] dark:text-[#A78BFA] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold custom-font-color">
                    Видосы, стикеры, Telegram Premium и бот @Mother
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Лента видео без 18+, настройка цвета шрифта и создание ботов через @Mother.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col justify-center">
            <div className="bg-zinc-50 dark:bg-[#0D0D0D] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 sm:p-7 space-y-5">
              {/* Segmented Auth Mode Tabs */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-zinc-200/70 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    mode === 'register'
                      ? 'bg-white dark:bg-black custom-font-color shadow-xs'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-black dark:hover:text-white'
                  }`}
                >
                  Регистрация
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    mode === 'login'
                      ? 'bg-white dark:bg-black custom-font-color shadow-xs'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-black dark:hover:text-white'
                  }`}
                >
                  Вход
                </button>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                  {mode === 'register' ? (
                    <UserPlus className="w-5 h-5" />
                  ) : (
                    <ShieldCheck className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h2 className="text-lg font-semibold custom-font-color">
                    {mode === 'register' ? 'Регистрация через Google' : 'Вход в SUPER NOVA'}
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {mode === 'register'
                      ? 'Создайте аккаунт в 1 клик через Google'
                      : 'Выберите свой аккаунт Google'}
                  </p>
                </div>
              </div>

              {mode === 'register' ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      Отображаемое имя (необязательно)
                    </label>
                    <input
                      type="text"
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      maxLength={80}
                      placeholder="Например: Алекс"
                      className="w-full h-10 px-3 rounded-xl bg-white dark:bg-black border border-zinc-200 dark:border-zinc-800 text-sm custom-font-color placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      Выберите @username (сохранится в Firebase)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-[#7C3AED] dark:text-[#A78BFA] font-medium">
                        @
                      </span>
                      <input
                        type="text"
                        value={customUsername}
                        onChange={(e) =>
                          setCustomUsername(
                            e.target.value.replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, ''),
                          )
                        }
                        maxLength={32}
                        placeholder="alex_matrix"
                        className="w-full h-10 pl-7 pr-3 rounded-xl bg-white dark:bg-black border border-zinc-200 dark:border-zinc-800 text-sm custom-font-color placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/50"
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-400">
                      {customUsername.trim()
                        ? customUsername.trim().length < 3
                          ? 'Минимум 3 латинских символа, цифры или _'
                          : `Адрес в базе: @${customUsername.trim()}`
                        : 'От 3 до 32 символов (a–z, 0–9, _). Можно изменить после входа.'}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  Войдите через Google, чтобы продолжить общение. Если вы ещё не заходили в
                  приложение, профиль создастся автоматически вместе с ключом E2EE и чатом @Mother.
                </p>
              )}

              {error && (
                <div className="p-3 rounded-xl bg-zinc-900 text-white border border-violet-500/40 text-xs">
                  {error}
                </div>
              )}

              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleAuth}
                className="w-full min-h-[46px] px-4 py-3 rounded-xl bg-black hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-200 disabled:opacity-60 text-white dark:text-black text-sm font-semibold transition-colors flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap"
              >
                <GoogleLogo className="w-4 h-4 shrink-0" />
                <span>
                  {loading
                    ? 'Подключение к Google...'
                    : mode === 'register'
                      ? 'Зарегистрироваться через Google'
                      : 'Войти через Google'}
                </span>
              </button>

              <p className="text-xs text-zinc-400 dark:text-zinc-500 text-center">
                Приватный ключ E2EE генерируется и хранится локально на устройстве.
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="px-6 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0A0A0A] text-center text-xs text-zinc-500 dark:text-zinc-400">
        Разработано <span className="font-semibold custom-font-color">Matrix Studio</span>
      </footer>
    </div>
  );
}
