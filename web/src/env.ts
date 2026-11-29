/** `?sim` in the URL: simulated kit and pad for headless tests. */
export const SIM = typeof location !== 'undefined' && /[?&]sim\b/.test(location.search);
