// -----------------------------------------------------------------------------
// Tiny persistent state in /data (the one writable volume): the cap period
// last seen, so a restart does not fire "price cap changed" again.
// -----------------------------------------------------------------------------

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

export function createStateStore(dir = process.env.DATA_DIR ?? '/data') {
  const file = path.join(dir, 'state.json');
  return {
    async read() {
      try {
        return JSON.parse(await readFile(file, 'utf8'));
      } catch {
        return {};
      }
    },
    async write(state) {
      await mkdir(dir, { recursive: true });
      const temporary = `${file}.tmp`;
      await writeFile(temporary, JSON.stringify(state));
      await rename(temporary, file);
    },
  };
}
