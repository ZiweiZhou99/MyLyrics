import * as darwin from './netease-progress-darwin';

export type { UIPlayerState } from './netease-progress-darwin';
export { parseProgressText, parseTimePart } from './netease-progress-darwin';

const impl =
  process.platform === 'win32'
    ? (require('./netease-progress-win32') as typeof import('./netease-progress-win32'))
    : darwin;

export const setAccessibilityAppName = impl.setAccessibilityAppName;
export const readPlayerStateFromNeteaseUI = impl.readPlayerStateFromNeteaseUI;
export const shouldHintAccessibility = impl.shouldHintAccessibility;
export const formatProgressHint = impl.formatProgressHint;
