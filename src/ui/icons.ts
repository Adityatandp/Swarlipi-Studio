import { svg } from './dom';

export type IconName =
  | 'undo'
  | 'redo'
  | 'keyboard'
  | 'plus'
  | 'copy'
  | 'arrowUp'
  | 'arrowDown'
  | 'trash'
  | 'close'
  | 'chevronDown'
  | 'chevronUp'
  | 'split'
  | 'bars'
  | 'check'
  | 'alert'
  | 'info'
  | 'sparkle'
  | 'clear'
  | 'meend'
  | 'group'
  | 'docNew';

export interface IconOptions {
  size?: number;
  className?: string;
  label?: string;
}

function buildIconPaths(name: IconName): SVGElement[] {
  switch (name) {
    case 'undo':
      return [
        svg('path', { d: 'M9 14 4 9l5-5' }),
        svg('path', { d: 'M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5v0a5.5 5.5 0 0 1-5.5 5.5H11' }),
      ];
    case 'redo':
      return [
        svg('path', { d: 'm15 14 5-5-5-5' }),
        svg('path', { d: 'M20 9H9.5A5.5 5.5 0 0 0 4 14.5v0A5.5 5.5 0 0 0 9.5 20H13' }),
      ];
    case 'keyboard':
      return [
        svg('rect', { x: 2, y: 5, width: 20, height: 14, rx: 2 }),
        svg('path', { d: 'M6 9h.01M10 9h.01M14 9h.01M18 9h.01' }),
        svg('path', { d: 'M6 13h.01M10 13h.01M14 13h.01M18 13h.01' }),
        svg('path', { d: 'M8 16h8' }),
      ];
    case 'plus':
      return [svg('path', { d: 'M12 5v14M5 12h14' })];
    case 'copy':
      return [
        svg('rect', { x: 9, y: 9, width: 12, height: 12, rx: 2 }),
        svg('path', { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' }),
      ];
    case 'arrowUp':
      return [svg('path', { d: 'm6 15 6-6 6 6' })];
    case 'arrowDown':
      return [svg('path', { d: 'm6 9 6 6 6-6' })];
    case 'trash':
      return [
        svg('path', { d: 'M3 6h18' }),
        svg('path', { d: 'M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2' }),
        svg('path', { d: 'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6' }),
        svg('path', { d: 'M10 11v6M14 11v6' }),
      ];
    case 'close':
      return [svg('path', { d: 'M18 6 6 18M6 6l12 12' })];
    case 'chevronDown':
      return [svg('path', { d: 'm6 9 6 6 6-6' })];
    case 'chevronUp':
      return [svg('path', { d: 'm18 15-6-6-6 6' })];
    case 'split':
      return [
        svg('rect', { x: 3, y: 4, width: 18, height: 6, rx: 1.5 }),
        svg('rect', { x: 3, y: 14, width: 18, height: 6, rx: 1.5 }),
      ];
    case 'bars':
      return [svg('path', { d: 'M4 6h16M4 12h16M4 18h10' })];
    case 'check':
      return [svg('path', { d: 'm5 12 5 5L20 7' })];
    case 'alert':
      return [
        svg('path', {
          d: 'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z',
        }),
        svg('path', { d: 'M12 9v4M12 17h.01' }),
      ];
    case 'info':
      return [svg('circle', { cx: 12, cy: 12, r: 9 }), svg('path', { d: 'M12 16v-4M12 8h.01' })];
    case 'sparkle':
      return [
        svg('path', {
          d: 'm12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z',
        }),
      ];
    case 'clear':
      return [
        svg('path', {
          d: 'm7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21',
        }),
        svg('path', { d: 'M22 21H7' }),
      ];
    case 'meend':
      return [svg('path', { d: 'M4 16C7.5 6.5 16.5 6.5 20 16' })];
    case 'group':
      return [svg('path', { d: 'M4 8c3.5 9.5 12.5 9.5 16 0' })];
    case 'docNew':
      return [
        svg('path', { d: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z' }),
        svg('path', { d: 'M14 2v6h6M12 18v-6M9 15h6' }),
      ];
  }
}

/** Build a crisp inline SVG icon via `createElementNS`. */
export function icon(name: IconName, options: IconOptions = {}): SVGSVGElement {
  const size = options.size ?? 16;
  const attrs: Record<string, string | number | undefined> = {
    viewBox: '0 0 24 24',
    width: size,
    height: size,
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': 2,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    class: options.className ? `icon ${options.className}` : 'icon',
    'aria-hidden': options.label ? undefined : 'true',
    role: options.label ? 'img' : undefined,
    'aria-label': options.label,
    focusable: 'false',
  };
  return svg('svg', attrs, buildIconPaths(name));
}
