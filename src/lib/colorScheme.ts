/**
 * The colour scheme of this page — read, never decided here.
 *
 * The PLATFORM owns the choice (the header's profile menu writes the cookie
 * `la-color-scheme`); the inline script in index.html resolves it to the class
 * `dark` on <html> before the first paint and keeps it current. CSS needs
 * nothing from this file: tokens (`bg-card`, `text-foreground`, …) and
 * Tailwind's `dark:` variant follow the class by themselves.
 *
 * Use the hook only where a colour is handed to something that is not CSS —
 * a third-party `theme` prop, a canvas, a chart library that wants a literal.
 */
import { useSyncExternalStore } from 'react';

export function isDark(): boolean {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
}

function subscribe(onChange: () => void): () => void {
  if (typeof MutationObserver === 'undefined') return () => {};
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => observer.disconnect();
}

/** True while the page is shown dark; re-renders when the platform's choice changes. */
export function useIsDark(): boolean {
  return useSyncExternalStore(subscribe, isDark, () => false);
}

/** The computed value of a CSS token (`cssColor('--chart-1')`) — for a canvas or a library that takes no `var()`. */
export function cssColor(token: string): string {
  if (typeof document === 'undefined') return '';
  return getComputedStyle(document.documentElement).getPropertyValue(token).trim();
}
