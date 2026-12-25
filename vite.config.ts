import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

function walkFiles(dir: string, root: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath, root));
    } else if (entry.isFile()) {
      const rel = path.relative(root, fullPath).split(path.sep).join('/');
      if (
        rel === 'sw.js' ||
        rel === 'sw-precache.json' ||
        rel.endsWith('.map') ||
        rel.endsWith('.woff')
      ) {
        continue;
      }
      results.push(rel);
    }
  }
  return results;
}

function swPrecachePlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'swarlipi-sw-precache',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      if (!fs.existsSync(outDir)) return;
      const files = walkFiles(outDir, outDir).sort();
      const hash = createHash('sha256');
      for (const rel of files) {
        hash.update(rel);
        hash.update(fs.readFileSync(path.join(outDir, rel)));
      }
      const version = hash.digest('hex').slice(0, 12);
      const assets = ['./', ...files.map((f) => `./${f}`)];

      fs.writeFileSync(
        path.join(outDir, 'sw-precache.json'),
        JSON.stringify({ version, assets }, null, 2) + '\n',
        'utf8',
      );

      const swPath = path.join(outDir, 'sw.js');
      if (fs.existsSync(swPath)) {
        const swContent = fs.readFileSync(swPath, 'utf8');
        const injected = swContent
          .replaceAll('__SW_CACHE_VERSION__', `swarlipi-${version}`)
          .replaceAll('__SW_PRECACHE_ASSETS__', () => JSON.stringify(assets, null, 2));
        fs.writeFileSync(swPath, injected, 'utf8');
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [swPrecachePlugin()],
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});
