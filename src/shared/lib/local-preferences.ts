// Optional UI hints only. IndexedDB remains authoritative and is never cleared here.
export const themeKey = 'leseflyt:theme';
export const draftKey = 'leseflyt:onboarding-draft:v1';

export function readHint(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeHint(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* The app can still work when the browser refuses optional storage. */
  }
}
