import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

const { name } = JSON.parse(await readFile('package.json', 'utf8'));
const css = await readFile('src/client/styles/layout.css', 'utf8');

await build({
  entryPoints: ['src/server/index.ts'],
  outfile: 'dist/index.js',
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node24',
  loader: { '.py': 'text' },
});

await build({
  entryPoints: ['src/client/index.tsx'],
  outfile: 'dist/client.js',
  bundle: true,
  format: 'cjs',
  platform: 'browser',
  target: 'es2022',
  loader: { '.png': 'dataurl' },
  external: ['react', '@deepseek-ai/dsh-client-ui-primitives/client'],
  banner: {
    js: `window.__ModuleLoader__.load({
      id: ${JSON.stringify(name)},
      meta: () => ({ stylesheets: { 'layout.css': { text: () => ${JSON.stringify(css)} } } }),
      factory(require) {
        const module = { exports: {} };`,
  },
  footer: { js: 'return module.exports; } });' },
});
