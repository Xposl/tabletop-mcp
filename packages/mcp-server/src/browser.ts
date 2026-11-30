import { spawn } from 'node:child_process';

/** Validates that a URL is strictly http(s) before passing it to the OS browser launcher. */
export function isSafeBrowserUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Opens an http(s) URL in the user's default system browser without invoking a shell. */
export function openInBrowser(url: string, platform: NodeJS.Platform = process.platform): boolean {
  if (!isSafeBrowserUrl(url)) return false;
  try {
    let command: string;
    let args: string[];
    if (platform === 'darwin') {
      command = 'open';
      args = [url];
    } else if (platform === 'win32') {
      command = 'cmd';
      args = ['/c', 'start', '', url];
    } else {
      command = 'xdg-open';
      args = [url];
    }
    const child = spawn(command, args, { detached: true, stdio: 'ignore' });
    child.unref();
    return true;
  } catch {
    return false;
  }
}
