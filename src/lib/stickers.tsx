import type { ReactNode } from 'react';

export interface StickerItem {
  id: string;
  packId: string;
  label: string;
  emoji: string;
  premiumOnly?: boolean;
  render: (size?: number) => ReactNode;
}

export interface StickerPack {
  id: string;
  title: string;
  premiumOnly?: boolean;
}

export const STICKER_PACKS: StickerPack[] = [
  { id: 'cat', title: 'Космо-Кот' },
  { id: 'owl', title: 'Крипто-Сова' },
  { id: 'premium', title: 'Premium Кристаллы', premiumOnly: true },
];

export const STICKERS: StickerItem[] = [
  // Pack 1: Космо-Кот
  {
    id: 'cat_hi',
    packId: 'cat',
    label: 'Привет!',
    emoji: '👋',
    render: (size = 112) => (
      <svg width={size} height={size} viewBox="0 0 120 120" fill="none">
        <circle cx="60" cy="64" r="42" fill="#18181B" stroke="#8B5CF6" strokeWidth="4" />
        <path d="M28 42L34 16L52 30" fill="#18181B" stroke="#8B5CF6" strokeWidth="4" strokeLinejoin="round" />
        <path d="M92 42L86 16L68 30" fill="#18181B" stroke="#8B5CF6" strokeWidth="4" strokeLinejoin="round" />
        <circle cx="46" cy="58" r="5" fill="#A78BFA" />
        <circle cx="74" cy="58" r="5" fill="#A78BFA" />
        <path d="M55 70L60 75L65 70" stroke="#F4F4F5" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M22 72C12 66 12 52 22 48" stroke="#A78BFA" strokeWidth="4" strokeLinecap="round" />
        <text x="60" y="103" textAnchor="middle" fill="#A78BFA" fontSize="13" fontWeight="700">ПРИВЕТ!</text>
      </svg>
    ),
  },
  {
    id: 'cat_cool',
    packId: 'cat',
    label: 'Круто',
    emoji: '😎',
    render: (size = 112) => (
      <svg width={size} height={size} viewBox="0 0 120 120" fill="none">
        <circle cx="60" cy="62" r="42" fill="#FFFFFF" stroke="#6D28D9" strokeWidth="4" />
        <path d="M28 40L34 16L52 28" fill="#FFFFFF" stroke="#6D28D9" strokeWidth="4" strokeLinejoin="round" />
        <path d="M92 40L86 16L68 28" fill="#FFFFFF" stroke="#6D28D9" strokeWidth="4" strokeLinejoin="round" />
        <rect x="33" y="48" width="22" height="14" rx="4" fill="#111111" />
        <rect x="65" y="48" width="22" height="14" rx="4" fill="#111111" />
        <path d="M55 54H65" stroke="#111111" strokeWidth="3" />
        <path d="M48 76C54 82 66 82 72 76" stroke="#6D28D9" strokeWidth="3.5" strokeLinecap="round" />
        <text x="60" y="102" textAnchor="middle" fill="#6D28D9" fontSize="13" fontWeight="700">КРУТО</text>
      </svg>
    ),
  },
  {
    id: 'cat_ok',
    packId: 'cat',
    label: 'Окей',
    emoji: '👌',
    render: (size = 112) => (
      <svg width={size} height={size} viewBox="0 0 120 120" fill="none">
        <rect x="18" y="20" width="84" height="84" rx="26" fill="#09090B" stroke="#A78BFA" strokeWidth="4" />
        <circle cx="44" cy="54" r="5" fill="#FFFFFF" />
        <circle cx="76" cy="54" r="5" fill="#FFFFFF" />
        <path d="M46 72L56 82L76 62" stroke="#10B981" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <text x="60" y="100" textAnchor="middle" fill="#E4E4E7" fontSize="12" fontWeight="700">ПРИНЯТО</text>
      </svg>
    ),
  },
  {
    id: 'cat_lol',
    packId: 'cat',
    label: 'Хаха',
    emoji: '😂',
    render: (size = 112) => (
      <svg width={size} height={size} viewBox="0 0 120 120" fill="none">
        <circle cx="60" cy="60" r="44" fill="#6D28D9" />
        <path d="M38 50L48 56L38 62" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M82 50L72 56L82 62" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M42 72C48 86 72 86 78 72Z" fill="#FFFFFF" />
        <text x="60" y="104" textAnchor="middle" fill="#C4B5FD" fontSize="13" fontWeight="700">ХАХА!</text>
      </svg>
    ),
  },

  // Pack 2: Крипто-Сова
  {
    id: 'owl_lock',
    packId: 'owl',
    label: 'Шифр',
    emoji: '🔐',
    render: (size = 112) => (
      <svg width={size} height={size} viewBox="0 0 120 120" fill="none">
        <rect x="20" y="18" width="80" height="84" rx="24" fill="#18181B" stroke="#8B5CF6" strokeWidth="4" />
        <circle cx="44" cy="52" r="12" fill="#FFFFFF" />
        <circle cx="76" cy="52" r="12" fill="#FFFFFF" />
        <circle cx="44" cy="52" r="5" fill="#6D28D9" />
        <circle cx="76" cy="52" r="5" fill="#6D28D9" />
        <path d="M55 64L60 72L65 64Z" fill="#F59E0B" />
        <rect x="46" y="78" width="28" height="16" rx="4" fill="#8B5CF6" />
        <path d="M52 78V73C52 68.5 68 68.5 68 73V78" stroke="#E4E4E7" strokeWidth="3" />
      </svg>
    ),
  },
  {
    id: 'owl_call',
    packId: 'owl',
    label: 'Созвон',
    emoji: '📞',
    render: (size = 112) => (
      <svg width={size} height={size} viewBox="0 0 120 120" fill="none">
        <circle cx="60" cy="60" r="44" fill="#FFFFFF" stroke="#111111" strokeWidth="4" />
        <path
          d="M42 36C38 40 36 50 44 64C52 78 64 84 72 82L82 72L72 62L66 66C60 63 55 57 52 51L56 45L46 35Z"
          fill="#6D28D9"
        />
        <path d="M72 34C82 38 86 48 86 54" stroke="#8B5CF6" strokeWidth="4" strokeLinecap="round" />
        <path d="M68 42C74 44 76 50 76 54" stroke="#A78BFA" strokeWidth="4" strokeLinecap="round" />
        <text x="60" y="102" textAnchor="middle" fill="#111111" fontSize="12" fontWeight="700">СОЗВОН?</text>
      </svg>
    ),
  },
  {
    id: 'owl_rocket',
    packId: 'owl',
    label: 'Поехали',
    emoji: '🚀',
    render: (size = 112) => (
      <svg width={size} height={size} viewBox="0 0 120 120" fill="none">
        <circle cx="60" cy="60" r="44" fill="#09090B" stroke="#A78BFA" strokeWidth="3.5" />
        <path d="M60 22C74 36 78 58 72 76H48C42 58 46 36 60 22Z" fill="#8B5CF6" />
        <circle cx="60" cy="48" r="8" fill="#FFFFFF" />
        <path d="M48 66L36 78L48 76Z" fill="#C4B5FD" />
        <path d="M72 66L84 78L72 76Z" fill="#C4B5FD" />
        <path d="M54 78L60 94L66 78Z" fill="#F59E0B" />
      </svg>
    ),
  },
  {
    id: 'owl_bot',
    packId: 'owl',
    label: 'Бот Mother',
    emoji: '🤖',
    render: (size = 112) => (
      <svg width={size} height={size} viewBox="0 0 120 120" fill="none">
        <rect x="24" y="30" width="72" height="64" rx="18" fill="#18181B" stroke="#A78BFA" strokeWidth="4" />
        <path d="M60 16V30" stroke="#A78BFA" strokeWidth="4" strokeLinecap="round" />
        <circle cx="60" cy="14" r="5" fill="#8B5CF6" />
        <rect x="38" y="48" width="16" height="12" rx="4" fill="#A78BFA" />
        <rect x="66" y="48" width="16" height="12" rx="4" fill="#A78BFA" />
        <path d="M44 74H76" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
        <text x="60" y="109" textAnchor="middle" fill="#8B5CF6" fontSize="11" fontWeight="700">MOTHER</text>
      </svg>
    ),
  },

  // Pack 3: Premium Кристаллы (Premium Only)
  {
    id: 'prem_star',
    packId: 'premium',
    label: 'Premium',
    emoji: '⭐',
    premiumOnly: true,
    render: (size = 112) => (
      <svg width={size} height={size} viewBox="0 0 120 120" fill="none">
        <circle cx="60" cy="60" r="45" fill="#09090B" stroke="#C084FC" strokeWidth="4" />
        <path
          d="M60 22L69.5 44.5L94 47L75.5 63.5L81 88L60 75L39 88L44.5 63.5L26 47L50.5 44.5Z"
          fill="#8B5CF6"
          stroke="#F5F3FF"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <text x="60" y="102" textAnchor="middle" fill="#E9D5FF" fontSize="11" fontWeight="700">PREMIUM</text>
      </svg>
    ),
  },
  {
    id: 'prem_crown',
    packId: 'premium',
    label: 'Корона',
    emoji: '👑',
    premiumOnly: true,
    render: (size = 112) => (
      <svg width={size} height={size} viewBox="0 0 120 120" fill="none">
        <rect x="18" y="20" width="84" height="80" rx="24" fill="#18181B" stroke="#A78BFA" strokeWidth="3.5" />
        <path
          d="M30 78L36 42L52 58L60 36L68 58L84 42L90 78H30Z"
          fill="#A78BFA"
          stroke="#FFFFFF"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <circle cx="60" cy="34" r="4" fill="#F59E0B" />
      </svg>
    ),
  },
  {
    id: 'prem_gem',
    packId: 'premium',
    label: 'Алмаз',
    emoji: '💎',
    premiumOnly: true,
    render: (size = 112) => (
      <svg width={size} height={size} viewBox="0 0 120 120" fill="none">
        <circle cx="60" cy="60" r="44" fill="#FFFFFF" stroke="#6D28D9" strokeWidth="4" />
        <path d="M40 38H80L94 56L60 90L26 56Z" fill="#7C3AED" stroke="#111111" strokeWidth="3" strokeLinejoin="round" />
        <path d="M26 56H94M40 38L50 56L60 90L70 56L80 38" stroke="#DDD6FE" strokeWidth="2.5" />
      </svg>
    ),
  },
  {
    id: 'prem_matrix',
    packId: 'premium',
    label: 'Matrix Studio',
    emoji: '✨',
    premiumOnly: true,
    render: (size = 112) => (
      <svg width={size} height={size} viewBox="0 0 120 120" fill="none">
        <rect x="16" y="22" width="88" height="76" rx="20" fill="#000000" stroke="#8B5CF6" strokeWidth="4" />
        <text x="60" y="56" textAnchor="middle" fill="#FFFFFF" fontSize="15" fontWeight="800">MATRIX</text>
        <text x="60" y="75" textAnchor="middle" fill="#A78BFA" fontSize="13" fontWeight="700">STUDIO</text>
      </svg>
    ),
  },
];

export function getStickerById(id: string): StickerItem | undefined {
  return STICKERS.find((s) => s.id === id);
}
