import { execFileSync } from 'node:child_process';
import { access, mkdtemp, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const archive = join(root, 'vendor/history-atlas.tar.gz');
const output = join(root, 'public/history-atlas');
const staging = await mkdtemp(join(root, '.history-atlas-'));

try {
  execFileSync('tar', ['-xzf', archive, '-C', staging], { stdio: 'inherit' });
  await access(join(staging, 'index.html'));
  await access(join(staging, 'catalog.json'));
  await access(join(staging, 'release.json'));

  const existing = await access(output).then(() => true, () => false);
  if (existing) {
    await access(join(output, 'release.json'));
    await rm(output, { recursive: true });
  }
  await rename(staging, output);
} finally {
  await rm(staging, { recursive: true, force: true });
}
