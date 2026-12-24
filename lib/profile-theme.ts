export const LEGACY_ACCENT_COLOR = "#c5a059";
export const DEFAULT_ACCENT_COLOR = "#007aff";

export const ACCENT_PRESETS = [
  "#007aff",
  "#2563eb",
  "#0a84ff",
  "#5856d6",
  "#34c759",
  "#ff9500",
] as const;

/** Gains and losses stay readable on the light canvas, independent of the accent. */
export const GAIN_COLOR = "#059669";
export const LOSS_COLOR = "#e11d48";

/**
 * Default light chrome. iOS blue is the accent; other accents recolour
 * buttons and highlights. Surfaces stay white / off-white.
 */
export const DEFAULT_PALETTE = {
  accent: DEFAULT_ACCENT_COLOR,
  accentHover: "#0066d6",
  positive: GAIN_COLOR,
  negative: LOSS_COLOR,
  muted: "#6b7280",
  placeholder: "#8e8e93",
  border: "#e5e7eb",
  borderStrong: "#d1d5db",
  bgHover: "#eef0f4",
  bgCard: "#ffffff",
} as const;

export const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

export const AVATAR_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AvatarMimeType = (typeof AVATAR_MIME_TYPES)[number];

export function isHexColor(value: string): boolean {
  return HEX_COLOR_RE.test(value);
}

export function isAvatarMimeType(value: string): value is AvatarMimeType {
  return (AVATAR_MIME_TYPES as readonly string[]).includes(value);
}

/** Old gold default becomes iOS blue so existing accounts pick up the new theme. */
export function resolvedAccentColor(accent: string | null | undefined): string {
  const hex = (accent ?? DEFAULT_ACCENT_COLOR).toLowerCase();
  if (!isHexColor(hex) || hex === LEGACY_ACCENT_COLOR) return DEFAULT_ACCENT_COLOR;
  return hex;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const n = hex.replace("#", "");
  return {
    r: parseInt(n.slice(0, 2), 16),
    g: parseInt(n.slice(2, 4), 16),
    b: parseInt(n.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const to = (c: number) =>
    Math.max(0, Math.min(255, Math.round(c)))
      .toString(16)
      .padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`;
}

function mixHex(from: string, toward: string, amount: number): string {
  const a = hexToRgb(from);
  const b = hexToRgb(toward);
  return rgbToHex(
    a.r + (b.r - a.r) * amount,
    a.g + (b.g - a.g) * amount,
    a.b + (b.b - a.b) * amount
  );
}

/** Darken a #rrggbb color toward black. Default 12% matches the original hover. */
export function darkenHex(hex: string, amount = 0.12): string {
  const { r, g, b } = hexToRgb(hex);
  const f = 1 - amount;
  return rgbToHex(r * f, g * f, b * f);
}

export type ThemePalette = {
  accent: string;
  accentHover: string;
  positive: string;
  negative: string;
  muted: string;
  placeholder: string;
  border: string;
  borderStrong: string;
  bgHover: string;
  bgCard: string;
};

/**
 * Build a light palette from one accent. iOS blue keeps the default tokens;
 * any other colour tints hover surfaces slightly. Gains stay green and
 * losses stay rose so money direction stays readable when the accent changes.
 */
export function paletteFromAccent(accent: string): ThemePalette {
  const hex = resolvedAccentColor(accent);
  if (hex === DEFAULT_ACCENT_COLOR) {
    return { ...DEFAULT_PALETTE };
  }
  return {
    accent: hex,
    accentHover: darkenHex(hex, 0.12),
    positive: GAIN_COLOR,
    negative: LOSS_COLOR,
    muted: DEFAULT_PALETTE.muted,
    placeholder: DEFAULT_PALETTE.placeholder,
    border: mixHex(DEFAULT_PALETTE.border, hex, 0.12),
    borderStrong: mixHex(DEFAULT_PALETTE.borderStrong, hex, 0.16),
    bgHover: mixHex(DEFAULT_PALETTE.bgHover, hex, 0.08),
    bgCard: DEFAULT_PALETTE.bgCard,
  };
}

export function themeCssVars(accent: string): Record<string, string> {
  const p = paletteFromAccent(accent);
  return {
    "--nw-accent": p.accent,
    "--nw-accent-hover": p.accentHover,
    "--nw-positive": p.positive,
    "--nw-negative": p.negative,
    "--nw-muted": p.muted,
    "--nw-placeholder": p.placeholder,
    "--nw-border": p.border,
    "--nw-border-strong": p.borderStrong,
    "--nw-bg-hover": p.bgHover,
    "--nw-bg-card": p.bgCard,
    "--color-accent": p.accent,
    "--color-accent-hover": p.accentHover,
    "--color-positive": p.positive,
    "--color-negative": p.negative,
    "--color-muted": p.muted,
    "--color-placeholder": p.placeholder,
    "--color-border": p.border,
    "--color-border-strong": p.borderStrong,
    "--color-bg-hover": p.bgHover,
    "--color-bg-card": p.bgCard,
  };
}

export function themeStyleText(accent: string): string {
  const vars = themeCssVars(accent);
  const body = Object.entries(vars)
    .map(([key, value]) => `${key}:${value}`)
    .join(";");
  return `:root{${body}}`;
}
