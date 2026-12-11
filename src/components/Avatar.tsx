import { useEffect, useState } from 'react';
import { Bookmark, Lock, Users } from 'lucide-react';

interface AvatarProps {
  name: string;
  color?: string;
  photoURL?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  isOnline?: boolean;
  isSaved?: boolean;
  isGroup?: boolean;
  isSecret?: boolean;
}

const SIZE_MAP = {
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-12 h-12 text-base',
  xl: 'w-16 h-16 text-xl',
} as const;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

export function Avatar({
  name,
  color = '#7C3AED',
  photoURL,
  size = 'md',
  isOnline,
  isSaved,
  isGroup,
  isSecret,
}: AvatarProps) {
  const sizeCls = SIZE_MAP[size];
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [photoURL]);

  return (
    <div className="relative shrink-0 select-none">
      {isSaved ? (
        <div
          className={`${sizeCls} rounded-full flex items-center justify-center bg-[#7C3AED] text-white font-semibold`}
        >
          <Bookmark className="w-5 h-5" />
        </div>
      ) : photoURL && !imgError ? (
        <img
          src={photoURL}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`${sizeCls} rounded-full object-cover bg-zinc-200 dark:bg-zinc-800`}
        />
      ) : (
        <div
          style={{ backgroundColor: color }}
          className={`${sizeCls} rounded-full flex items-center justify-center text-white font-semibold`}
        >
          {isGroup ? <Users className="w-5 h-5" /> : getInitials(name)}
        </div>
      )}

      {isSecret && (
        <span
          title="Секретный чат (E2EE)"
          className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center ring-2 ring-white dark:ring-[#0A0A0A]"
        >
          <Lock className="w-2.5 h-2.5" />
        </span>
      )}

      {!isSecret && isOnline && (
        <span
          title="В сети"
          className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0A0A0A]"
        />
      )}
    </div>
  );
}
