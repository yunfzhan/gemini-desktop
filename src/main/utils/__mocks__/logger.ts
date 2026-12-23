/**
 * Manual mock for the logger module.
 *
 * Vitest automatically uses files in __mocks__ directories when vi.mock() is called
 * for the parent module. This provides a centralized mock that all tests share.
 *
 * Usage in tests:
 * ```typescript
 * vi.mock('../../src/main/utils/logger'); // Uses this __mocks__ file automatically
 * import { mockLogger } from '../../src/main/utils/logger'; // Import for assertions
 *
 * // In test:
 * expect(mockLogger.warn).toHaveBeenCalledWith('some message');
 * ```
 *
 * @module src/main/utils/__mocks__/logger
 */
import { vi, beforeEach } from 'vitest';

/**
 * Mock logger instance with all logging methods.
 * Tests can import this directly to make assertions.
 */
export const mockLogger = {
    log: vi.fn(),
    error: vi.fn(),
    warn: vi.fn(),
    debug: vi.fn(),
};

/**
 * Mock createLogger function that returns the shared mockLogger.
 * This mirrors the real logger module's API.
 */
export const createLogger = vi.fn().mockReturnValue(mockLogger);

const BROKEN_STDIO_ERROR_CODES = new Set([
    'EPIPE',
    'EIO',
    'EBADF',
    'ERR_STREAM_DESTROYED',
    'ERR_STREAM_WRITE_AFTER_END',
]);

export const isBrokenStdioError = vi.fn((error: unknown): boolean => {
    if (!error || typeof error !== 'object') {
        return false;
    }
    const err = error as NodeJS.ErrnoException;
    if (typeof err.code === 'string' && BROKEN_STDIO_ERROR_CODES.has(err.code)) {
        return true;
    }
    return typeof err.message === 'string' && /\b(EPIPE|EIO|EBADF)\b/.test(err.message);
});

export const ensureStdioErrorGuards = vi.fn();
export const resetStdioErrorState = vi.fn();

/**
 * Resets all mock functions. Call in beforeEach if needed.
 */
export function resetMockLogger(): void {
    mockLogger.log.mockClear();
    mockLogger.error.mockClear();
    mockLogger.warn.mockClear();
    mockLogger.debug.mockClear();
    createLogger.mockClear();
    isBrokenStdioError.mockClear();
    ensureStdioErrorGuards.mockClear();
    resetStdioErrorState.mockClear();
}

// Auto-reset between tests when this module is imported
beforeEach(() => {
    resetMockLogger();
});
