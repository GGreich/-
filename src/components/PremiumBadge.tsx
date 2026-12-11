import { Star } from 'lucide-react';

export function PremiumBadge({ size = 'sm' }: { size?: 'sm' | 'md' }) {
  const cls = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';
  return (
    <span
      title="Gramline Premium (выдано администратором)"
      className="inline-flex items-center justify-center text-[#8B5CF6] dark:text-[#A78BFA] shrink-0"
    >
      <Star className={`${cls} fill-current`} />
    </span>
  );
}
