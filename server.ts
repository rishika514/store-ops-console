import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const CONTROL_PLANE_PORT = Number(process.env.CONTROL_PLANE_PORT || 0);
const RAW_BACKEND_PORT = Number(process.env.BACKEND_PORT || 8100);
const BACKEND_PORT =
  CONTROL_PLANE_PORT && RAW_BACKEND_PORT === CONTROL_PLANE_PORT ? 8100 : RAW_BACKEND_PORT;
const RAW_WSE_PORT = Number(process.env.WSE_PORT || 8101);
const WSE_PORT =
  RAW_WSE_PORT === BACKEND_PORT || (CONTROL_PLANE_PORT && RAW_WSE_PORT === CONTROL_PLANE_PORT)
    ? 8101
    : RAW_WSE_PORT;
const BACKEND_URL = `http://127.0.0.1:${BACKEND_PORT}`;
const IS_PROD = process.env.NODE_ENV === 'production';

let backendProcess: ChildProcess | null = null;

function resolvePythonBin(): string {
  const venvPython = path.join(__dirname, '.venv', 'bin', 'python');
  if (fs.existsSync(venvPython)) {
    return venvPython;
  }
  return 'python3';
}

function normalizeDatabaseUrl(rawUrl?: string): string {
  const defaultPath = path.join(__dirname, 'backend', 'store_ops.db');
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return `sqlite+aiosqlite:///${defaultPath}`;
  }
  let normalized = trimmed;
  if (normalized.startsWith('sqlite+pysqlite://')) {
    normalized = `sqlite+aiosqlite://${normalized.slice('sqlite+pysqlite://'.length)}`;
  } else if (normalized.startsWith('sqlite://') && !normalized.startsWith('sqlite+aiosqlite://')) {
    normalized = `sqlite+aiosqlite://${normalized.slice('sqlite://'.length)}`;
  }
  if (
    normalized === 'sqlite+aiosqlite:///./store_ops.db' ||
    normalized === 'sqlite+aiosqlite:///store_ops.db'
  ) {
    return `sqlite+aiosqlite:///${defaultPath}`;
  }
  return normalized;
}

function checkBackendHealth(): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get(`${BACKEND_URL}/health`, { timeout: 1000 }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        resolve(false);
        return;
      }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          resolve(parsed?.service === 'store-ops-console');
        } catch {
          resolve(false);
        }
      });
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function ensureBackendRunning(): Promise<void> {
  if (await checkBackendHealth()) {
    return;
  }

  const pythonBin = resolvePythonBin();
  backendProcess = spawn(
    pythonBin,
    [
      '-m',
      'uvicorn',
      'backend.main:app',
      '--host',
      '127.0.0.1',
      '--port',
      String(BACKEND_PORT),
    ],
    {
      cwd: __dirname,
      stdio: ['ignore', 'inherit', 'inherit'],
      env: {
        ...process.env,
        BACKEND_PORT: String(BACKEND_PORT),
        WSE_PORT: String(WSE_PORT),
        DATABASE_URL: normalizeDatabaseUrl(process.env.DATABASE_URL),
      },
    },
  );

  backendProcess.on('error', (err) => {
    console.error('[backend] failed to spawn uvicorn:', err.message);
    backendProcess = null;
  });

  backendProcess.on('exit', (code, signal) => {
    if (signal !== 'SIGTERM' && signal !== 'SIGINT') {
      console.error(`[backend] uvicorn exited (code=${code}, signal=${signal})`);
    }
    backendProcess = null;
  });

  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (await checkBackendHealth()) {
      return;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  console.warn('[backend] FastAPI did not answer /health within 20s; continuing proxy startup.');
}

function stopBackend(): void {
  if (backendProcess && !backendProcess.killed) {
    backendProcess.kill('SIGTERM');
    backendProcess = null;
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', true);

  app.get('/health', (_req, res) => {
    const req = http.get(`${BACKEND_URL}/health`, { timeout: 1000 }, (upstream) => {
      if (upstream.statusCode !== 200) {
        upstream.resume();
        res.status(200).json({ status: 'ok', service: 'store-ops-console', backend: 'starting' });
        return;
      }
      let body = '';
      upstream.setEncoding('utf8');
      upstream.on('data', (chunk) => {
        body += chunk;
      });
      upstream.on('end', () => {
        try {
          res.status(200).json(JSON.parse(body));
        } catch {
          res.status(200).json({ status: 'ok', service: 'store-ops-console' });
        }
      });
    });
    req.on('error', () => {
      res.status(200).json({ status: 'ok', service: 'store-ops-console', backend: 'starting' });
    });
    req.on('timeout', () => {
      req.destroy();
      res.status(200).json({ status: 'ok', service: 'store-ops-console', backend: 'starting' });
    });
  });

  const apiProxy = createProxyMiddleware({
    target: BACKEND_URL,
    changeOrigin: false,
    xfwd: true,
    pathFilter: ['/auth', '/api', '/wse'],
  });

  const wsProxy = createProxyMiddleware({
    target: BACKEND_URL,
    ws: true,
    changeOrigin: false,
    xfwd: true,
    pathFilter: ['/wse'],
  });

  app.use(apiProxy);

  const server = http.createServer(app);
  server.on('upgrade', wsProxy.upgrade);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[store-ops] Server listening on http://0.0.0.0:${PORT} (proxying backend -> ${BACKEND_URL})`);
    void ensureBackendRunning();
  });

  const shutdown = () => {
    stopBackend();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  process.on('exit', stopBackend);
}

startServer().catch((err) => {
  console.error('[store-ops] Failed to start server:', err);
  stopBackend();
  process.exit(1);
});
