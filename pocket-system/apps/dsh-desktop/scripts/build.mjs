import * as esbuild from 'esbuild'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outdir = join(root, 'lib')
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
const id = pkg.name

await mkdir(outdir, { recursive: true })

// Host plugin: ESM for Cordis (DeepSeek workspace bridge).
await esbuild.build({
  absWorkingDir: root,
  entryPoints: [join(root, 'src/index.ts')],
  outfile: join(outdir, 'index.js'),
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: ['node20'],
  packages: 'external',
  logLevel: 'info',
})

await esbuild.build({
  absWorkingDir: root,
  entryPoints: [join(root, 'src/client/index.tsx')],
  outfile: join(outdir, 'client.js'),
  bundle: true,
  format: 'cjs',
  platform: 'browser',
  target: ['es2022'],
  jsx: 'automatic',
  external: ['react', 'react/jsx-runtime', 'react-dom'],
  loader: { '.css': 'text' },
  logLevel: 'info',
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  banner: {
    js: `window.__ModuleLoader__.load({
\tid: ${JSON.stringify(id)},
\tfactory: (require) => {
\t\tvar module = { exports: {} };
\t\tvar exports = module.exports;
`,
  },
  footer: {
    js: `\t\treturn module.exports;
\t}
});
`,
  },
})

const built = await readFile(join(outdir, 'client.js'), 'utf8')
if (!built.includes('window.__ModuleLoader__.load')) {
  throw new Error('client.js missing __ModuleLoader__.load registration')
}
if (built.includes('export {') || /^\s*import\s/m.test(built)) {
  throw new Error('client.js still looks like ESM; DSH requires ModuleLoader CJS')
}

const host = await readFile(join(outdir, 'index.js'), 'utf8')
if (!host.includes('workspace bridge') && !host.includes('startWorkspaceBridgeServer')) {
  throw new Error('lib/index.js missing workspace bridge')
}

console.log(`built lib/index.js and lib/client.js (${id})`)
