import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildServiceWorkerSource,
  selectCorePrecacheUrls,
} from './src/shared/pwa/swBuilder';

const packageJson = JSON.parse(
  fs.readFileSync(path.resolve(import.meta.dirname, 'package.json'), 'utf8')
) as { version?: string };

const APP_VERSION = packageJson.version ?? '1.0.0';
const BUILD_TIME = new Date().toISOString();

function collectFilesRecursively(dir: string, rootDir = dir): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFilesRecursively(fullPath, rootDir));
    } else if (entry.isFile()) {
      const rel = path.relative(rootDir, fullPath).split(path.sep).join('/');
      if (
        rel !== 'sw.js' &&
        rel !== 'version.json' &&
        rel !== '_headers' &&
        !rel.endsWith('.map') &&
        !rel.endsWith('.woff') &&
        !rel.startsWith('models/')
      ) {
        files.push(rel);
      }
    }
  }
  return files.sort();
}

/**
 * Zero-dependency Vite build plugin that emits a versioned offline Service Worker
 * (`dist/sw.js`) with lightweight core-shell precaching, strict MIME validation
 * against SPA HTML fallback poisoning, plus `dist/version.json`.
 */
function pwaOfflinePlugin(): Plugin {
  let outDir = path.resolve(import.meta.dirname, 'dist');

  return {
    name: 'mast2-pwa-offline',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const relativeFiles = collectFilesRecursively(outDir);
      const hash = crypto.createHash('sha256');
      for (const rel of relativeFiles) {
        hash.update(rel);
        hash.update(fs.readFileSync(path.join(outDir, rel)));
      }
      const buildId = hash.digest('hex').slice(0, 12);
      const indexHtmlPath = path.join(outDir, 'index.html');
      const indexHtml = fs.existsSync(indexHtmlPath)
        ? fs.readFileSync(indexHtmlPath, 'utf8')
        : '';
      const precacheUrls = selectCorePrecacheUrls(relativeFiles, indexHtml);

      const modelsDir = path.join(outDir, 'models');
      const modelsHash = crypto.createHash('sha256');
      if (fs.existsSync(modelsDir)) {
        const modelFiles = fs
          .readdirSync(modelsDir)
          .filter((name) => !name.endsWith('.map'))
          .sort();
        for (const name of modelFiles) {
          modelsHash.update(name);
          modelsHash.update(fs.readFileSync(path.join(modelsDir, name)));
        }
      }
      const modelsBuildId = modelsHash.digest('hex').slice(0, 10) || 'v1';

      const swSource = buildServiceWorkerSource({
        appVersion: APP_VERSION,
        buildId,
        precacheUrls,
        modelsBuildId,
      });

      fs.writeFileSync(path.join(outDir, 'sw.js'), swSource, 'utf8');
      fs.writeFileSync(
        path.join(outDir, 'version.json'),
        JSON.stringify(
          {
            version: APP_VERSION,
            buildId,
            builtAt: BUILD_TIME,
          },
          null,
          2
        ),
        'utf8'
      );
    },
  };
}

export default defineConfig({
  clearScreen: false,
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
    __APP_BUILD_TIME__: JSON.stringify(BUILD_TIME),
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
  },
  plugins: [react(), tailwindcss(), pwaOfflinePlugin()],
});
