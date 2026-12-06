import readline from 'readline';

export interface Key {
  name?: string;
  ctrl?: boolean;
  meta?: boolean;
  shift?: boolean;
  sequence?: string;
}

export interface KeyLoop {
  /** Stop delivering keys and restore the terminal (e.g. before running an inquirer prompt). */
  pause(): void;
  /** Resume raw-mode key delivery after pause(). */
  resume(): void;
  /** Stop for good. Safe to call more than once. */
  stop(): void;
}

export class NotInteractiveError extends Error {
  constructor(feature: string) {
    super(`${feature} needs an interactive terminal (TTY). Run it directly in a terminal, not through a pipe or CI.`);
    this.name = 'NotInteractiveError';
  }
}

export function isInteractive(): boolean {
  return !!process.stdin.isTTY && !!process.stdout.isTTY;
}

export function requireInteractive(feature: string): void {
  if (!isInteractive()) throw new NotInteractiveError(feature);
}

/**
 * Puts stdin in raw mode and calls `onKey` for every keypress, and `onResize` when the
 * terminal is resized. All listeners are removed and the terminal restored by stop().
 */
export function startKeyLoop(onKey: (str: string | undefined, key: Key) => void, onResize?: () => void): KeyLoop {
  readline.emitKeypressEvents(process.stdin);

  let active = false;
  let stopped = false;

  const keyHandler = (str: string | undefined, key: Key | undefined) => {
    if (!active) return;
    onKey(str, key ?? { sequence: str ?? '' });
  };
  const resizeHandler = () => {
    if (active) onResize?.();
  };

  const resume = () => {
    if (stopped || active) return;
    active = true;
    if (process.stdin.isTTY) process.stdin.setRawMode(true);
    process.stdin.on('keypress', keyHandler);
    process.stdout.on('resize', resizeHandler);
    process.stdin.resume();
  };

  const pause = () => {
    if (!active) return;
    active = false;
    process.stdin.removeListener('keypress', keyHandler);
    process.stdout.removeListener('resize', resizeHandler);
    if (process.stdin.isTTY) process.stdin.setRawMode(false);
    process.stdin.pause();
  };

  resume();

  return {
    pause,
    resume,
    stop: () => {
      pause();
      stopped = true;
    }
  };
}
