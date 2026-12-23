import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { mockApp, mockSession, mockBrowserWindow } = vi.hoisted(() => {
    const mockApp = {
        commandLine: {
            appendSwitch: vi.fn(),
            hasSwitch: vi.fn().mockReturnValue(false),
        },
        isPackaged: false,
        isReady: vi.fn().mockReturnValue(true),
        on: vi.fn(),
        whenReady: vi.fn().mockResolvedValue(undefined),
        requestSingleInstanceLock: vi.fn().mockReturnValue(true),
        exit: vi.fn(),
        quit: vi.fn(),
        setName: vi.fn(),
        setAppUserModelId: vi.fn(),
        setPath: vi.fn(),
        getPath: vi.fn().mockReturnValue('/mock/userData'),
        getVersion: vi.fn().mockReturnValue('1.0.0'),
    };

    const mockSession = {
        defaultSession: {
            webRequest: {
                onHeadersReceived: vi.fn(),
                onBeforeSendHeaders: vi.fn(),
                onCompleted: vi.fn(),
            },
        },
    };

    const mockBrowserWindow = {
        getAllWindows: vi.fn().mockReturnValue([]),
    };

    return { mockApp, mockSession, mockBrowserWindow };
});

vi.mock('electron', () => ({
    app: mockApp,
    session: mockSession,
    BrowserWindow: mockBrowserWindow,
    crashReporter: {
        start: vi.fn(),
    },
}));

vi.mock('../../../src/main/utils/logger');

// Mock the platform adapter factory instead of constants
const mockAdapter = vi.hoisted(() => ({
    id: 'linux-wayland' as const,
    applyAppConfiguration: vi.fn(),
    applyAppUserModelId: vi.fn(),
    getHotkeyRegistrationPlan: vi.fn().mockReturnValue({
        mode: 'wayland-dbus',
        waylandStatus: {
            isWayland: true,
            desktopEnvironment: 'kde',
            deVersion: '6',
            portalAvailable: true,
            portalMethod: 'none',
        },
    }),
    getWaylandStatus: vi.fn().mockReturnValue({
        isWayland: true,
        desktopEnvironment: 'kde',
        deVersion: '6',
        portalAvailable: true,
        portalMethod: 'none',
    }),
    shouldQuitOnWindowAllClosed: vi.fn().mockReturnValue(true),
}));

vi.mock('../../../src/main/platform/platformAdapterFactory', () => ({
    getPlatformAdapter: vi.fn().mockReturnValue(mockAdapter),
}));

vi.mock('../../../src/main/utils/paths', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../../../src/main/utils/paths')>();
    return {
        ...actual,
        getDistHtmlPath: vi.fn().mockReturnValue('/mock/dist/index.html'),
        getIconPath: vi.fn().mockReturnValue('/mock/icon.png'),
    };
});

vi.mock('fs', () => ({
    existsSync: vi.fn().mockReturnValue(false),
}));

vi.mock('../../../src/main/utils/security', () => ({
    setupHeaderStripping: vi.fn(),
    setupWebviewSecurity: vi.fn(),
    setupMediaPermissions: vi.fn(),
}));

vi.mock('../../../src/main/utils/sandboxInit', () => ({}));

vi.mock('../../../src/main/store', () => ({
    default: vi.fn(),
}));

const mockWindowManagerInstances = vi.hoisted(
    () =>
        [] as Array<{
            setQuitting: ReturnType<typeof vi.fn>;
            getMainWindow: ReturnType<typeof vi.fn>;
            getMainWindowInstance: ReturnType<typeof vi.fn>;
            createMainWindow: ReturnType<typeof vi.fn>;
            restoreFromTray: ReturnType<typeof vi.fn>;
            setAlwaysOnTop: ReturnType<typeof vi.fn>;
            isAlwaysOnTop: ReturnType<typeof vi.fn>;
        }>
);

vi.mock('../../../src/main/managers/windowManager', () => {
    return {
        default: class WindowManager {
            setQuitting = vi.fn();
            getMainWindow = vi.fn().mockReturnValue(null);
            getMainWindowInstance = vi.fn().mockReturnValue(null);
            createMainWindow = vi.fn();
            restoreFromTray = vi.fn();
            setAlwaysOnTop = vi.fn();
            isAlwaysOnTop = vi.fn().mockReturnValue(false);
            constructor() {
                mockWindowManagerInstances.push(this);
                return;
            }
        },
    };
});

vi.mock('../../../src/main/managers/ipcManager', () => {
    return {
        default: class IpcManager {
            setupIpcHandlers = vi.fn();
            setNotificationManager = vi.fn();
            getTabStateIpcHandler = vi.fn().mockReturnValue(undefined);
            initializeTextPrediction = vi.fn().mockResolvedValue(undefined);
            dispose = vi.fn();
            constructor() {
                return;
            }
        },
    };
});

vi.mock('../../../src/main/managers/hotkeyManager', () => {
    return {
        default: class HotkeyManager {
            registerShortcuts = vi.fn();
            unregisterAll = vi.fn();
            constructor() {
                return;
            }
        },
    };
});

vi.mock('../../../src/main/managers/trayManager', () => {
    return {
        default: class TrayManager {
            createTray = vi.fn();
            destroyTray = vi.fn();
            constructor() {
                return;
            }
        },
    };
});

vi.mock('../../../src/main/managers/badgeManager', () => {
    return {
        default: class BadgeManager {
            setMainWindow = vi.fn();
            constructor() {
                return;
            }
        },
    };
});

vi.mock('../../../src/main/managers/updateManager', () => {
    return {
        default: class UpdateManager {
            startPeriodicChecks = vi.fn();
            destroy = vi.fn();
            constructor() {
                return;
            }
        },
    };
});

vi.mock('../../../src/main/managers/exportManager', () => {
    return {
        default: class ExportManager {
            constructor() {
                return;
            }
        },
    };
});

vi.mock('../../../src/main/managers/llmManager', () => {
    return {
        default: class LlmManager {
            dispose = vi.fn();
            constructor() {
                return;
            }
        },
    };
});

vi.mock('../../../src/main/managers/notificationManager', () => {
    return {
        default: class NotificationManager {
            dispose = vi.fn();
            onResponseComplete = vi.fn();
            constructor() {
                return;
            }
        },
    };
});

vi.mock('../../../src/main/managers/menuManager', () => {
    return {
        default: class MenuManager {
            buildMenu = vi.fn();
            setupContextMenu = vi.fn();
            constructor() {
                return;
            }
        },
    };
});

describe('main.ts', () => {
    const trackedProcessEvents = ['uncaughtException', 'unhandledRejection', 'SIGTERM', 'SIGINT'] as const;
    let initialProcessListeners: Map<(typeof trackedProcessEvents)[number], Set<(...args: unknown[]) => void>>;

    beforeEach(() => {
        vi.resetModules();
        vi.clearAllMocks();
        mockWindowManagerInstances.length = 0;

        initialProcessListeners = new Map(
            trackedProcessEvents.map((eventName) => [
                eventName,
                new Set(process.listeners(eventName) as Array<(...args: unknown[]) => void>),
            ])
        );
    });

    afterEach(() => {
        for (const eventName of trackedProcessEvents) {
            const before = initialProcessListeners.get(eventName) ?? new Set();
            for (const listener of process.listeners(eventName) as Array<(...args: unknown[]) => void>) {
                if (!before.has(listener)) {
                    process.removeListener(eventName, listener);
                }
            }
        }
        vi.useRealTimers();
        vi.restoreAllMocks();
        vi.resetModules();
    });

    const getLatestRegisteredHandler = (
        eventName: (typeof trackedProcessEvents)[number]
    ): ((...args: unknown[]) => void) => {
        const before = initialProcessListeners.get(eventName) ?? new Set();
        const added = (process.listeners(eventName) as Array<(...args: unknown[]) => void>).filter(
            (listener) => !before.has(listener)
        );
        expect(added.length).toBeGreaterThan(0);
        return added[added.length - 1]!;
    };

    const getActivateHandler = (): ((event: unknown, hasVisibleWindows?: boolean) => void) => {
        const call = vi.mocked(mockApp.on).mock.calls.find(([eventName]) => eventName === 'activate');
        expect(call).toBeDefined();
        return call![1] as (event: unknown, hasVisibleWindows?: boolean) => void;
    };

    it('calls adapter.applyAppConfiguration() on startup', async () => {
        await import('../../../src/main/main');

        expect(mockAdapter.applyAppConfiguration).toHaveBeenCalledWith(mockApp, expect.anything());
    });

    it('calls adapter.applyAppUserModelId() on startup', async () => {
        await import('../../../src/main/main');

        expect(mockAdapter.applyAppUserModelId).toHaveBeenCalledWith(mockApp);
    });

    it('does not enable GlobalShortcutsPortal chromium flag', async () => {
        await import('../../../src/main/main');

        const appendCalls = vi.mocked(mockApp.commandLine.appendSwitch).mock.calls;
        const hasGlobalShortcutsPortal = appendCalls.some(
            ([flag, value]) => flag === 'enable-features' && value === 'GlobalShortcutsPortal'
        );
        expect(hasGlobalShortcutsPortal).toBe(false);
    });

    describe('activate event (macOS dock click)', () => {
        it('restores a hidden main window when activate fires', async () => {
            await import('../../../src/main/main');
            await Promise.resolve();

            const wm = mockWindowManagerInstances[mockWindowManagerInstances.length - 1]!;
            wm.createMainWindow.mockClear();
            wm.getMainWindow.mockReturnValue({
                isDestroyed: vi.fn().mockReturnValue(false),
                isVisible: vi.fn().mockReturnValue(false),
                isMinimized: vi.fn().mockReturnValue(false),
            });

            const activateHandler = getActivateHandler();
            activateHandler({}, false);

            expect(wm.restoreFromTray).toHaveBeenCalledTimes(1);
            expect(wm.createMainWindow).not.toHaveBeenCalled();
        });

        it('restores a minimized main window when activate fires', async () => {
            await import('../../../src/main/main');
            await Promise.resolve();

            const wm = mockWindowManagerInstances[mockWindowManagerInstances.length - 1]!;
            wm.createMainWindow.mockClear();
            wm.getMainWindow.mockReturnValue({
                isDestroyed: vi.fn().mockReturnValue(false),
                isVisible: vi.fn().mockReturnValue(true),
                isMinimized: vi.fn().mockReturnValue(true),
            });

            const activateHandler = getActivateHandler();
            activateHandler({}, true);

            expect(wm.restoreFromTray).toHaveBeenCalledTimes(1);
            expect(wm.createMainWindow).not.toHaveBeenCalled();
        });

        it('does not restore or recreate when main window is already visible and hasVisibleWindows is true', async () => {
            await import('../../../src/main/main');
            await Promise.resolve();

            const wm = mockWindowManagerInstances[mockWindowManagerInstances.length - 1]!;
            wm.createMainWindow.mockClear();
            wm.getMainWindow.mockReturnValue({
                isDestroyed: vi.fn().mockReturnValue(false),
                isVisible: vi.fn().mockReturnValue(true),
                isMinimized: vi.fn().mockReturnValue(false),
            });

            const activateHandler = getActivateHandler();
            activateHandler({}, true);

            expect(wm.restoreFromTray).not.toHaveBeenCalled();
            expect(wm.createMainWindow).not.toHaveBeenCalled();
        });

        it('recreates main window when main window is missing and no windows are visible', async () => {
            await import('../../../src/main/main');
            await Promise.resolve();

            const wm = mockWindowManagerInstances[mockWindowManagerInstances.length - 1]!;
            wm.createMainWindow.mockClear();
            wm.getMainWindow.mockReturnValue(null);

            const activateHandler = getActivateHandler();
            activateHandler({}, false);

            expect(wm.createMainWindow).toHaveBeenCalledWith({ startHidden: false });
            expect(wm.restoreFromTray).not.toHaveBeenCalled();
        });
    });

    describe('uncaughtException and gracefulShutdown guards', () => {
        it('ignores broken stdio errors (EIO/EPIPE) without shutting down', async () => {
            vi.useFakeTimers();
            const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);

            await import('../../../src/main/main');
            const handler = getLatestRegisteredHandler('uncaughtException');
            const wm = mockWindowManagerInstances[mockWindowManagerInstances.length - 1]!;

            handler(Object.assign(new Error('write EIO'), { code: 'EIO' }));
            handler(Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }));

            vi.advanceTimersByTime(1000);

            expect(wm.setQuitting).not.toHaveBeenCalled();
            expect(exitSpy).not.toHaveBeenCalled();
        });

        it('exits immediately on re-entrant uncaughtException during shutdown instead of looping', async () => {
            vi.useFakeTimers();
            const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);

            await import('../../../src/main/main');
            const handler = getLatestRegisteredHandler('uncaughtException');
            const wm = mockWindowManagerInstances[mockWindowManagerInstances.length - 1]!;

            handler(new Error('Fatal crash 1'));
            expect(wm.setQuitting).toHaveBeenCalledTimes(1);
            expect(exitSpy).not.toHaveBeenCalled();

            // Second fatal exception during shutdown must force exit instead of re-entering shutdown
            handler(new Error('Fatal crash 2'));
            expect(exitSpy).toHaveBeenCalledWith(1);
            expect(wm.setQuitting).toHaveBeenCalledTimes(1);
        });

        it('guards gracefulShutdown against duplicate SIGTERM signals', async () => {
            vi.useFakeTimers();
            const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);

            await import('../../../src/main/main');
            const sigtermHandler = getLatestRegisteredHandler('SIGTERM');
            const wm = mockWindowManagerInstances[mockWindowManagerInstances.length - 1]!;

            sigtermHandler();
            sigtermHandler();

            vi.advanceTimersByTime(500);

            expect(wm.setQuitting).toHaveBeenCalledTimes(1);
            expect(exitSpy).toHaveBeenCalledTimes(1);
            expect(exitSpy).toHaveBeenCalledWith(0);
        });
    });
});
