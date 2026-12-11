import { Plus, Youtube } from 'lucide-react';
import type { UserPublicProfile, VideoPost } from '../types/messenger';
import { Avatar } from './Avatar';
import { extractYouTubeVideoId } from '../lib/youtube';

interface StoriesBarProps {
  currentUser: UserPublicProfile;
  stories: VideoPost[];
  compact?: boolean;
  onAddStory: () => void;
  onSelectStory: (storyIndex: number) => void;
}

export function StoriesBar({
  currentUser,
  stories,
  compact = false,
  onAddStory,
  onSelectStory,
}: StoriesBarProps) {
  return (
    <div
      className={`flex items-center gap-3 overflow-x-auto thin-scrollbar ${
        compact ? 'px-3 py-2.5 border-b border-zinc-200 dark:border-zinc-800' : 'px-4 sm:px-6 py-3'
      }`}
    >
      {/* Add Story Button (+ Telegram Style) */}
      <button
        type="button"
        onClick={onAddStory}
        className="flex flex-col items-center gap-1.5 shrink-0 w-16 cursor-pointer group"
      >
        <div className="relative p-0.5 rounded-full border-2 border-dashed border-[#7C3AED]/70 group-hover:border-[#7C3AED] transition-colors">
          <Avatar
            name={currentUser.displayName}
            color={currentUser.avatarColor}
            photoURL={currentUser.photoURL}
            size={compact ? 'md' : 'lg'}
          />
          <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#7C3AED] text-white flex items-center justify-center ring-2 ring-white dark:ring-[#0A0A0A]">
            <Plus className="w-3 h-3" />
          </span>
        </div>
        <span className="text-[11px] font-medium custom-font-color truncate w-full text-center">
          История
        </span>
      </button>

      {/* Story Rings */}
      {stories.map((story, idx) => {
        const isYt = Boolean(extractYouTubeVideoId(story.videoUrl));
        return (
          <button
            key={story.id}
            type="button"
            onClick={() => onSelectStory(idx)}
            title={story.title}
            className="flex flex-col items-center gap-1.5 shrink-0 w-16 cursor-pointer group"
          >
            <div className="relative p-[2.5px] rounded-full bg-gradient-to-tr from-[#6D28D9] via-[#8B5CF6] to-[#C084FC] group-hover:scale-105 transition-transform">
              <div className="p-[2px] rounded-full bg-white dark:bg-[#0A0A0A]">
                <Avatar
                  name={story.authorName}
                  color="#7C3AED"
                  size={compact ? 'md' : 'lg'}
                />
              </div>
              {isYt && (
                <span
                  title="YouTube онлайн"
                  className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-black text-[#A78BFA] border border-violet-500/50 flex items-center justify-center"
                >
                  <Youtube className="w-3 h-3" />
                </span>
              )}
            </div>
            <span className="text-[11px] text-zinc-600 dark:text-zinc-300 truncate w-full text-center">
              {story.authorName.split(' ')[0]}
            </span>
          </button>
        );
      })}
    </div>
  );
}
