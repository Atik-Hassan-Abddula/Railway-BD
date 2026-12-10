import { avatarInitial } from "@/lib/user-display";
import { cn } from "@/lib/cn";

export type AvatarSize = "sm" | "md" | "lg";

const SIZES: Record<AvatarSize, string> = {
  sm: "h-8 w-8 text-xs",
  md: "h-9 w-9 text-sm",
  lg: "h-12 w-12 text-base",
};

export interface UserAvatarProps {
  name?: string | null;
  size?: AvatarSize;
  className?: string;
}

/**
 * Circular initial avatar. No profile-image upload is supported by the app,
 * so the first letter of the name is always the honest fallback.
 */
export function UserAvatar({ name, size = "md", className }: UserAvatarProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 via-blue-700 to-slate-900 font-semibold text-white ring-2 ring-white/10",
        SIZES[size],
        className,
      )}
    >
      {avatarInitial(name)}
    </span>
  );
}
