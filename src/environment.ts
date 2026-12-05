/** `false` during server-side rendering, where `window`, `document` and `localStorage` don't exist. */
export const isBrowser = (): boolean => typeof window !== 'undefined';
