import { mkdir, copyFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
const require = createRequire(import.meta.url);
const source = path.dirname(require.resolve('swagger-ui-dist/package.json'));
await mkdir('public/swagger', { recursive: true });
for (const name of ['swagger-ui.css', 'swagger-ui-bundle.js']) {
  await copyFile(path.join(source, name), path.join('public/swagger', name));
}
