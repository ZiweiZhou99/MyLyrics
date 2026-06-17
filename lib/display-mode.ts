export type DisplayMode = 'standard' | 'compact' | 'stealth';

export const DISPLAY_MODES: DisplayMode[] = ['standard', 'compact', 'stealth'];

export const DISPLAY_MODE_LABELS: Record<DisplayMode, string> = {
  standard: '标准',
  compact: '紧凑',
  stealth: '隐蔽',
};

export const DISPLAY_MODE_BOUNDS: Record<
  DisplayMode,
  { width: number; height: number; minWidth: number; minHeight: number }
> = {
  standard: { width: 480, height: 560, minWidth: 360, minHeight: 400 },
  compact: { width: 400, height: 360, minWidth: 320, minHeight: 280 },
  stealth: { width: 680, height: 148, minWidth: 320, minHeight: 112 },
};
