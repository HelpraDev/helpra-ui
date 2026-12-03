import { cx } from "../../primitives/utils/cx.js";

const alphanumericTokenPattern = /[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu;
const combiningMarkPattern = /\p{M}+/gu;

export interface AvatarInitialsOptions {
  readonly fallback: string;
  readonly singleWordLength?: 1 | 2 | undefined;
}

export function avatarInitialsFor(
  value: string | null | undefined,
  options: AvatarInitialsOptions
): string {
  const tokens = extractInitialTokens(value);
  if (tokens.length === 0) {
    return options.fallback;
  }

  if (tokens.length === 1) {
    const firstToken = tokens[0] ?? "";
    const singleWordLength = options.singleWordLength ?? 1;
    const initials = Array.from(firstToken)
      .slice(0, singleWordLength)
      .join("")
      .toLocaleUpperCase("ru-RU");
    return initials || options.fallback;
  }

  const initials = tokens
    .slice(0, 2)
    .map((token) => Array.from(token)[0] ?? "")
    .join("")
    .toLocaleUpperCase("ru-RU");

  return initials || options.fallback;
}

function extractInitialTokens(value: string | null | undefined): readonly string[] {
  if (typeof value !== "string") {
    return [];
  }

  return (value.normalize("NFC").match(alphanumericTokenPattern) ?? [])
    .map((token) => token.replace(combiningMarkPattern, ""))
    .filter((token) => token.length > 0);
}

export type ProfileAvatarSize = "sm" | "md";

export interface ProfileAvatarProps {
  readonly accessibleLabel?: string | undefined;
  readonly className?: string | undefined;
  readonly label: string;
  readonly size?: ProfileAvatarSize | undefined;
  readonly title?: string | undefined;
}

export function ProfileAvatar({
  accessibleLabel,
  className,
  label,
  size = "md",
  title
}: ProfileAvatarProps) {
  const initials = avatarInitialsFor(label, { fallback: "?", singleWordLength: 2 });
  return (
    <span
      aria-hidden={accessibleLabel ? undefined : true}
      aria-label={accessibleLabel}
      className={cx("helpra-profile-avatar", `helpra-profile-avatar--${size}`, className)}
      role={accessibleLabel ? "img" : undefined}
      title={title ?? label}
    >
      {initials}
    </span>
  );
}
