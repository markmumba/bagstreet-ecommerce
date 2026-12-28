import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

/** Tells public/sw.js which files make up this build, so phones can keep them and open at once. */
export function offlineFiles(): Plugin {
  let outDir = '';
  let files: string[] = [];
  return {
    name: 'offline-files',
    apply: 'build',
    configResolved(config) { outDir = path.resolve(config.root, config.build.outDir); },
    writeBundle(_, bundle) {
      files = Object.keys(bundle).filter((file) => file.startsWith('assets/') && !file.endsWith('.map')).sort().map((file) => `/${file}`);
      files.push('/icon-192.png');
    },
    closeBundle() {
      if (files.length === 0) return;
      const html = readFileSync(path.join(outDir, 'index.html'));
      const worker = path.join(outDir, 'sw.js');
      const source = readFileSync(worker, 'utf8');
      const version = createHash('sha256').update(html).update(source).update(files.join()).digest('hex').slice(0, 12);
      const filled = source.replace("{ version: 'dev', files: [] }", () => JSON.stringify({ version, files }));
      if (filled === source) throw new Error('sw.js has no place for the list of files.');
      writeFileSync(worker, filled);
    },
  };
}
