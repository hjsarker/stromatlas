import { build } from 'esbuild'
import { cpSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
rmSync('dist', { recursive: true, force: true })
cpSync('public', 'dist', { recursive: true, filter: (p) => !p.endsWith('/network.json') })
await build({
  entryPoints: ['src/app.tsx'],
  bundle: true,
  outfile: 'dist/atlas.js',
  external: ['./inter.woff2'],
  target: 'es2022',
  jsx: 'automatic',
  minify: true,
  legalComments: 'eof',
  define: { 'process.env.NODE_ENV': '"production"' },
})
let html = readFileSync('dist/index.html', 'utf-8')
for (const name of ['atlas.css', 'atlas.js']) {
  const version = createHash('sha256')
    .update(readFileSync('dist/' + name))
    .digest('hex')
    .slice(0, 10)
  html = html.replace(name, name + '?v=' + version)
}
writeFileSync('dist/index.html', html)
