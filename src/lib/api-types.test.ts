import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const web = path.resolve(__dirname, '../..');

describe('API types (J3)', () => {
  it('src/lib/openapi.d.ts is generated from the committed openapi/openapi.json', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'meal-openapi-'));
    try {
      const out = path.join(dir, 'openapi.d.ts');
      // Run the package's own script with this Node: `node_modules/.bin/openapi-typescript` is a
      // shell script, which Windows cannot execute (it needs the `.cmd` shim and a shell).
      const cli = path.join(web, 'node_modules/openapi-typescript/bin/cli.js');
      execFileSync(process.execPath, [cli, 'openapi/openapi.json', '-o', out], {
        cwd: web,
        stdio: 'pipe',
      });
      expect(
        readFileSync(path.join(web, 'src/lib/openapi.d.ts'), 'utf8'),
        'stale: run `pnpm api:types`',
      ).toBe(readFileSync(out, 'utf8'));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
});
