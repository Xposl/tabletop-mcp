/** Validates that a URL is strictly http(s) before passing it to the OS browser launcher. */
export function isSafeBrowserUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
