import type { CSSProperties } from 'react';

interface SuperNovaLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const LOGO_SIZES = {
  sm: 'w-8 h-8 rounded-lg',
  md: 'w-10 h-10 rounded-xl',
  lg: 'w-12 h-12 rounded-2xl',
} as const;

/**
 * Brand logo: geometric purple "M" on a pure black background.
 */
export function SuperNovaLogo({ size = 'md', className = '' }: SuperNovaLogoProps) {
  return (
    <div
      aria-label="SUPER NOVA"
      className={`${LOGO_SIZES[size]} bg-black border border-violet-500/50 supernova-logo-glow flex items-center justify-center shrink-0 select-none ${className}`}
    >
      <svg
        viewBox="0 0 40 40"
        className="w-[70%] h-[70%]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="sn_m_grad" x1="6" y1="8" x2="34" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#D8B4FE" />
            <stop offset="50%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#6D28D9" />
          </linearGradient>
        </defs>
        <path
          d="M7 31V9.5C7 8.67 7.98 8.23 8.61 8.77L20 18.6L31.39 8.77C32.02 8.23 33 8.67 33 9.5V31"
          stroke="url(#sn_m_grad)"
          strokeWidth="4.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

interface SuperNovaTitleProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

interface LetterSpec {
  char: string;
  color: string;
  x: string;
  y: string;
  rot: string;
}

// Multicolored vibrant non-red palette so every letter arrives with its own cosmic hue
const TITLE_LETTERS: LetterSpec[] = [
  { char: 'S', color: '#8B5CF6', x: '-16px', y: '-22px', rot: '-14deg' },
  { char: 'U', color: '#3B82F6', x: '-8px', y: '20px', rot: '10deg' },
  { char: 'P', color: '#06B6D4', x: '6px', y: '-24px', rot: '-8deg' },
  { char: 'E', color: '#10B981', x: '-10px', y: '22px', rot: '12deg' },
  { char: 'R', color: '#F59E0B', x: '14px', y: '-18px', rot: '-12deg' },
  { char: ' ', color: 'transparent', x: '0px', y: '0px', rot: '0deg' },
  { char: 'N', color: '#D946EF', x: '-14px', y: '-22px', rot: '14deg' },
  { char: 'O', color: '#6366F1', x: '10px', y: '22px', rot: '-10deg' },
  { char: 'V', color: '#14B8A6', x: '-6px', y: '-24px', rot: '8deg' },
  { char: 'A', color: '#A855F7', x: '18px', y: '18px', rot: '-14deg' },
];

export function SuperNovaTitle({ size = 'md', className = '' }: SuperNovaTitleProps) {
  const sizeClass =
    size === 'lg'
      ? 'text-2xl sm:text-3xl tracking-[0.1em]'
      : size === 'sm'
        ? 'text-sm tracking-[0.08em]'
        : 'text-lg tracking-[0.09em]';

  return (
    <span
      aria-label="SUPER NOVA"
      className={`inline-flex items-center font-extrabold uppercase whitespace-nowrap shrink-0 select-none ${sizeClass} ${className}`}
    >
      {TITLE_LETTERS.map((item, idx) => {
        if (item.char === ' ') {
          return (
            <span
              key={`space-${idx}`}
              className={size === 'lg' ? 'w-2.5' : size === 'sm' ? 'w-1' : 'w-1.5'}
              aria-hidden="true"
            />
          );
        }

        const style = {
          color: item.color,
          '--sn-delay': `${idx * 65}ms`,
          '--sn-x': item.x,
          '--sn-y': item.y,
          '--sn-rot': item.rot,
        } as CSSProperties;

        return (
          <span
            key={`${item.char}-${idx}`}
            style={style}
            className="supernova-letter"
            aria-hidden="true"
          >
            {item.char}
          </span>
        );
      })}
    </span>
  );
}
