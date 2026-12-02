import { execFileSync } from 'node:child_process'
import { cp, mkdir, rm } from 'node:fs/promises'
import { build } from 'esbuild'

await rm('dist', { recursive: true, force: true })
await cp('public', 'dist', { recursive: true })
await mkdir('dist/fonts', { recursive: true })
for (const [family, weights] of [['barlow-condensed', [700]], ['manrope', [400, 500, 600, 700, 800]], ['ibm-plex-mono', [400, 500]]]) {
  for (const weight of weights) {
    const name = `${family}-latin-${weight}-normal.woff2`
    await cp(`node_modules/@fontsource/${family}/files/${name}`, `dist/fonts/${name}`)
  }
}

await build({ entryPoints: ['src/app.mjs'], outfile: 'dist/app.js', bundle: true, minify: true, format: 'esm', target: 'es2020' })

if (process.env.NETLIFY === 'true') {
  const site = new URL(process.env.DEPLOY_PRIME_URL ?? process.env.URL ?? 'https://gym-management-app-260462.netlify.app')
  if (site.protocol === 'http:' && site.hostname.endsWith('.netlify.app')) site.protocol = 'https:'
  if (site.protocol !== 'https:' || site.username || site.password || !/^[a-z\d.-]+$/i.test(site.hostname) || site.port) {
    throw new Error('Android builds require a public HTTPS deployment.')
  }
  execFileSync('bash', ['scripts/android-apk.sh', site.origin], { stdio: 'inherit' })
}
