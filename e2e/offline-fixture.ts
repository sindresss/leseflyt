import { test } from '@playwright/test';
import { preview } from 'vite';

/** A real unavailable origin, independent of browser-specific offline emulation. */
export const offlineTest = test.extend<{
  offlineOrigin: { url: string; disconnect: () => Promise<void> };
}>({
  offlineOrigin: async ({ browserName }, runTest) => {
    const server = await preview({
      configFile: false,
      logLevel: 'silent',
      preview: { host: '127.0.0.1', port: 0 },
    });
    let stopped: Promise<void> | undefined;
    const disconnect = () => (stopped ??= server.close());
    try {
      const address = server.httpServer.address();
      if (!address || typeof address === 'string') {
        throw new Error(`Testserveren for ${browserName} mangler port.`);
      }
      await runTest({ url: `http://127.0.0.1:${address.port}`, disconnect });
    } finally {
      await disconnect();
    }
  },
});
