/**
 * Pure shared hex color tokens for roles and templates.
 * Keep free of React, CSS variables, or higher-layer imports.
 */

export const FALLBACK_ROLE_COLOR = "#64748B";
export const CHEF_ROLE_COLOR = "#EF4444";
export const DEFAULT_TEMPLATE_COLOR = "#6366F1";

export const ROLE_COLOR_PALETTE: readonly string[] = [
  DEFAULT_TEMPLATE_COLOR, // Indigo
  "#0EA5E9", // Sky
  "#10B981", // Emerald
  "#F59E0B", // Amber
  "#F97316", // Orange
  "#EC4899", // Pink
  "#8B5CF6", // Violet
  "#14B8A6", // Teal
];

export const TEMPLATE_COLOR_PALETTE: readonly string[] = ROLE_COLOR_PALETTE;
