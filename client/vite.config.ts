import react from '@vitejs/plugin-react';
import { createLogger } from 'vite';
import { defineConfig } from 'vitest/config';

// The live-update socket (/socket.io) is closed whenever a tab is refreshed or closed, or the API restarts.
// Vite then prints "ws proxy error: write ECONNABORTED" (or ECONNRESET / EPIPE). These are normal disconnects,
// and Socket.io reconnects by itself, so only those codes are hidden. Every other proxy error is still shown.
const NORMAL_DISCONNECT = new Set(['ECONNABORTED', 'ECONNRESET', 'EPIPE']);
const logger = createLogger();
const logError = logger.error;
logger.error = (msg, options) => {
  const code = (options?.error as NodeJS.ErrnoException | undefined)?.code;
  if (msg.includes('ws proxy') && code && NORMAL_DISCONNECT.has(code)) return;
  logError(msg, options);
};

export default defineConfig({
  customLogger: logger,
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:4000',
      '/socket.io': { target: 'http://localhost:4000', ws: true },
    },
  },
  build: { chunkSizeWarningLimit: 1600 },
  test: {
    environment: 'happy-dom',
    globals: true,
    exclude: ['e2e/**', 'node_modules/**'],
  },
});
