import { useId } from "react";
import type { HTMLAttributes } from "react";
import { cx } from "../../primitives/utils/cx.js";

export type HelpraMascotMood = "idle" | "thinking" | "happy" | "sleeping";

export interface HelpraMascotProps {
  readonly className?: string | undefined;
  /** Compatibility alias: maps truthy `flap` to animated wing motion. */
  readonly flap?: boolean | undefined;
  readonly label?: string | undefined;
  /** Compatibility alias: maps truthy `loading` to `mood="thinking"`. */
  readonly loading?: boolean | undefined;
  readonly mood?: HelpraMascotMood | undefined;
  readonly size?: number | undefined;
}

export function HelpraMascot({
  className,
  flap = false,
  label,
  loading = false,
  mood,
  size = 32
}: HelpraMascotProps) {
  const uid = useId().replace(/:/g, "");
  const maskId = `helpra-mascot-cut-${uid}`;
  const resolvedMood: HelpraMascotMood = mood ?? (loading ? "thinking" : flap ? "happy" : "idle");
  const isFlapping = flap || resolvedMood === "happy" || resolvedMood === "thinking";
  const isThinking = loading || resolvedMood === "thinking";
  const height = Math.round((size * 507) / 635);

  return (
    <svg
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={cx(
        "helpra-mascot",
        `helpra-mascot--${resolvedMood}`,
        isFlapping && "helpra-mascot--flap",
        isThinking && "helpra-mascot--loading",
        className
      )}
      data-mood={resolvedMood}
      fill="currentColor"
      height={height}
      overflow="visible"
      role={label ? "img" : undefined}
      viewBox="8 52 635 507"
      width={size}
    >
      <defs>
        <mask id={maskId}>
          <rect fill="white" height={600} width={660} x={0} y={0} />
          <circle cx={325.5} cy={350.5} fill="black" r={138.5} />
        </mask>
      </defs>
      <g mask={`url(#${maskId})`}>
        <g className="helpra-mascot__wing" style={{ transformOrigin: "325.5px 350.5px" }}>
          <ellipse cx={145.3} cy={222.4} rx={171.4} ry={118.8} transform="rotate(64.2 145.3 222.4)" />
          <ellipse cx={181.2} cy={470.4} rx={95.1} ry={77.2} transform="rotate(-24.9 181.2 470.4)" />
        </g>
        <g
          className="helpra-mascot__wing helpra-mascot__wing--r"
          style={{ transformOrigin: "325.5px 350.5px" }}
        >
          <ellipse cx={505.7} cy={222.4} rx={171.4} ry={118.8} transform="rotate(-64.2 505.7 222.4)" />
          <ellipse cx={469.8} cy={470.4} rx={95.1} ry={77.2} transform="rotate(24.9 469.8 470.4)" />
        </g>
      </g>
      <circle cx={325.5} cy={350.5} r={116.5} />
      {resolvedMood === "sleeping" ? (
        <>
          <rect className="helpra-mascot__eye" height={8} rx={4} width={34} x={269} y={338} />
          <rect className="helpra-mascot__eye" height={8} rx={4} width={34} x={348} y={338} />
        </>
      ) : (
        <>
          <rect className="helpra-mascot__eye" height={42} rx={15} width={30} x={271} y={321} />
          <rect className="helpra-mascot__eye" height={42} rx={15} width={30} x={350} y={321} />
        </>
      )}
    </svg>
  );
}

export interface HelpraMascotAvatarProps extends HelpraMascotProps {
  readonly medallion?: boolean | undefined;
}

export function HelpraMascotAvatar({
  className,
  flap,
  label,
  loading,
  medallion = false,
  mood,
  size = 36
}: HelpraMascotAvatarProps) {
  const resolvedMood: HelpraMascotMood = mood ?? (loading ? "thinking" : flap ? "happy" : "idle");
  return (
    <span
      className={cx(
        "helpra-mascot-avatar",
        medallion && "helpra-mascot-avatar--medallion",
        resolvedMood === "thinking" && "is-thinking",
        resolvedMood === "sleeping" && "is-sleeping",
        className
      )}
      style={{ height: size, width: size }}
    >
      <HelpraMascot
        flap={flap}
        label={label}
        loading={loading}
        mood={mood}
        size={Math.round(size * 0.62)}
      />
    </span>
  );
}

export interface HelpraThinkingProps extends HTMLAttributes<HTMLSpanElement> {
  readonly label?: string | undefined;
  readonly size?: number | undefined;
}

export function HelpraThinking({
  className,
  label = "Helpra думает…",
  size = 24,
  ...props
}: HelpraThinkingProps) {
  return (
    <span {...props} aria-live="polite" className={cx("helpra-thinking", className)} role="status">
      <HelpraMascot mood="thinking" size={size} />
      <span className="helpra-thinking__label">{label}</span>
    </span>
  );
}
