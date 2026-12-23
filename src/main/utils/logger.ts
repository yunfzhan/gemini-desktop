/**
 * Simple logger utility for the Electron main process.
 * Provides consistent log formatting with prefixes.
 *
 * @module Logger
 */

import { app } from 'electron';
import type { Logger } from '../types';

const BROKEN_STDIO_ERROR_CODES = new Set([
    'EPIPE',
    'EIO',
    'EBADF',
    'ERR_STREAM_DESTROYED',
    'ERR_STREAM_WRITE_AFTER_END',
]);

interface StdioGuardState {
    broken: boolean;
}

const STDIO_GUARD_STATE = Symbol.for('gemini-desktop.stdioGuardState');

type GuardableStream = {
    on?: (event: string, listener: (error: unknown) => void) => unknown;
    destroyed?: boolean;
    [STDIO_GUARD_STATE]?: StdioGuardState;
};

/**
 * Check whether an error indicates a closed/revoked stdout or stderr stream
 * (e.g., EPIPE or EIO after a launching terminal closes).
 */
export function isBrokenStdioError(error: unknown): boolean {
    if (!error || typeof error !== 'object') {
        return false;
    }

    const err = error as NodeJS.ErrnoException;
    if (typeof err.code === 'string' && BROKEN_STDIO_ERROR_CODES.has(err.code)) {
        return true;
    }

    return typeof err.message === 'string' && /\b(EPIPE|EIO|EBADF)\b/.test(err.message);
}

function attachStreamErrorGuard(stream: GuardableStream | undefined): void {
    if (!stream || typeof stream.on !== 'function') {
        return;
    }

    if (stream[STDIO_GUARD_STATE]) {
        return;
    }

    const state: StdioGuardState = { broken: false };
    stream[STDIO_GUARD_STATE] = state;

    stream.on('error', (error: unknown) => {
        if (isBrokenStdioError(error)) {
            state.broken = true;
        }
    });
}

function isStreamBroken(stream: GuardableStream | undefined): boolean {
    if (!stream) {
        return false;
    }

    return Boolean(stream[STDIO_GUARD_STATE]?.broken || stream.destroyed);
}

/**
 * Attach idempotent error listeners to stdout and stderr so asynchronous stream
 * errors (EPIPE/EIO/EBADF) do not escalate into uncaughtException storms.
 */
export function ensureStdioErrorGuards(
    streams: ReadonlyArray<GuardableStream | undefined> = [
        process.stdout as unknown as GuardableStream,
        process.stderr as unknown as GuardableStream,
    ]
): void {
    for (const stream of streams) {
        attachStreamErrorGuard(stream);
    }
}

/**
 * Reset tracked broken-stream flags (intended for unit tests).
 */
export function resetStdioErrorState(
    streams: ReadonlyArray<GuardableStream | undefined> = [
        process.stdout as unknown as GuardableStream,
        process.stderr as unknown as GuardableStream,
    ]
): void {
    for (const stream of streams) {
        if (stream?.[STDIO_GUARD_STATE]) {
            stream[STDIO_GUARD_STATE].broken = false;
        }
    }
}

/**
 * Check if we're in production mode.
 * Uses app.isPackaged when available, falls back to NODE_ENV check.
 * Lazily evaluated to handle early startup scenarios.
 */
function isProduction(): boolean {
    try {
        return app.isPackaged;
    } catch {
        // app may not be ready yet during very early startup
        return process.env.NODE_ENV === 'production';
    }
}

/**
 * Creates a logger instance with a consistent prefix.
 *
 * @param prefix - The prefix to prepend to all log messages (e.g., '[WindowManager]')
 * @returns Logger object with log, error, warn, and debug methods
 *
 * @example
 * const logger = createLogger('[MyModule]');
 * logger.log('Hello world'); // [MyModule] Hello world
 * logger.debug('Debug info'); // Only logs in development mode
 * logger.error('Something failed'); // [MyModule] Something failed
 */
export function createLogger(prefix: string): Logger {
    ensureStdioErrorGuards();

    /**
     * Safely writes to console, skipping broken streams and catching synchronous
     * write errors (such as EPIPE/EIO when stdout/stderr is closed or revoked).
     */
    const safeWrite = (method: 'log' | 'error' | 'warn', message: string, args: unknown[]): void => {
        const targetStream = (method === 'log' ? process.stdout : process.stderr) as unknown as
            GuardableStream | undefined;
        if (isStreamBroken(targetStream)) {
            return;
        }

        try {
            console[method](`${prefix} ${message}`, ...args);
        } catch {
            // Swallow all console errors to prevent logging failures from crashing the app.
            // Common cases include EPIPE/EIO errors when stdout/stderr is closed (e.g., detached process).
            // In production, it's safer to silently fail logging than to crash.
        }
    };

    return {
        /**
         * Log an info message.
         * @param message - Message to log
         * @param args - Additional arguments
         */
        log(message: string, ...args: unknown[]): void {
            safeWrite('log', message, args);
        },

        /**
         * Log an error message.
         * @param message - Message to log
         * @param args - Additional arguments
         */
        error(message: string, ...args: unknown[]): void {
            safeWrite('error', message, args);
        },

        /**
         * Log a warning message.
         * @param message - Message to log
         * @param args - Additional arguments
         */
        warn(message: string, ...args: unknown[]): void {
            safeWrite('warn', message, args);
        },

        /**
         * Log a debug message (only in development mode).
         * In production, this is a no-op with minimal overhead.
         * @param message - Message to log
         * @param args - Additional arguments
         */
        debug(message: string, ...args: unknown[]): void {
            // Early exit in production - minimal overhead (just a function call + boolean check)
            if (isProduction()) return;
            safeWrite('log', `[DEBUG] ${message}`, args);
        },
    };
}
