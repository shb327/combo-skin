// `npm run prerender -- <site folder> [--missing-copies <file>]`: writes the site's route pages,
// 404.html, sitemap.xml and robots.txt into the folder (spec 022). The folder holds the built
// index.html and the data files with their manifest; `--missing-copies` names a JSON list of catalog
// picture keys that are not on the image host. `npm run prerender` builds this file with Vite (the
// app's own modules, catalog and documents) and runs the result with Node.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { prerenderSite } from '../src/meta/prerender.ts'

function main(args) {
  const [folder, flag, list, ...rest] = args
  if (!folder || rest.length > 0 || (flag !== undefined && (flag !== '--missing-copies' || !list))) {
    throw new Error('Usage: npm run prerender -- <site folder> [--missing-copies <file>]')
  }
  const site = resolve(folder)
  const missingCopies = list ? JSON.parse(readFileSync(list, 'utf8')) : []
  if (!Array.isArray(missingCopies) || !missingCopies.every((key) => typeof key === 'string')) {
    throw new Error(`${list} is not a list of keys`)
  }
  const written = prerenderSite(
    {
      read: (path) => {
        const file = join(site, path)
        return existsSync(file) ? readFileSync(file, 'utf8') : null
      },
      write: (path, body) => {
        const file = join(site, path)
        mkdirSync(dirname(file), { recursive: true })
        writeFileSync(file, body)
      },
    },
    { missingCopies },
  )
  const pages = written.filter((path) => path.endsWith('.html'))
  console.log(`Prerendered ${pages.length} pages, sitemap.xml and robots.txt`)
}

try {
  main(process.argv.slice(2))
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}
