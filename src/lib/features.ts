/**
 * Online features: sign-in, groups, scoreboards and server-run daily puzzles
 * (src/worker). Off by default, so the app is fully offline and account-free;
 * build with VITE_ONLINE=true to turn them on.
 */
export const ONLINE = import.meta.env.VITE_ONLINE === 'true';
