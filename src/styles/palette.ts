/**
 * Shared JS color palette tokens for dynamic role styling and fallbacks.
 * Keep pure (zero React or domain imports).
 */

export { FALLBACK_ROLE_COLOR, ROLE_COLOR_PALETTE } from "../utils/colors";

export interface RoleCardTintStyle {
  backgroundColor: string;
  boxShadow: string;
  borderColor?: string;
}

export function getRoleCardTintStyle(
  color: string,
  options?: { hasConflict?: boolean; bgAlpha?: string; borderAlpha?: string },
): RoleCardTintStyle {
  const bgAlpha = options?.bgAlpha ?? "22";
  const accent = options?.hasConflict ? "var(--rp-danger)" : color;
  const style: RoleCardTintStyle = {
    backgroundColor: `${color}${bgAlpha}`,
    boxShadow: `inset 3.5px 0 0 ${accent}`,
  };
  if (options?.hasConflict) {
    style.borderColor = "var(--rp-danger)";
  } else if (options?.borderAlpha) {
    style.borderColor = `${color}${options.borderAlpha}`;
  }
  return style;
}
