// Publish public/data to the movi-data repo, which GitHub Pages serves at https://data.movi.guru.
// The site's JSON (~750 MB) lives only there, so rebuilding data never grows this repo, and the main
// site keeps its own 1 GB Pages budget for pages.
//
//   node scripts/publish-data.mjs            commit and force-push (replaces the previous data)
//   node scripts/publish-data.mjs --dry-run  build the commits locally without pushing
//
// One push of the whole tree can time out on a slow link, so the upload goes in chunks of about
// CHUNK_BYTES: each chunk is a commit adding more files on top of the last, pushed in turn. The chain
// starts with no parent, so the repo holds only the current data. The parts go to a side branch, and the
// live branch moves once, when everything is there: Pages publishes whatever the live branch holds, so
// a half-uploaded one would take most films offline for some minutes.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve, sep } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const DATA = join(ROOT, 'public', 'data')
const REMOTE = 'https://github.com/prashantkeshr/movi-data.git'
const BRANCH = 'main'
const UPLOAD_BRANCH = 'upload'
const DOMAIN = 'data.movi.guru'
const CHUNK_BYTES = 60_000_000
const dryRun = process.argv.includes('--dry-run')

if (!existsSync(join(DATA, 'search', 'core.json'))) {
  console.error(`No data at ${DATA}. Run data-builder/compile_frontend_data.py --top 50000 first.`)
  process.exit(1)
}

/** Every data file (leftover "-Shiva" sync copies excluded), as a path inside public/data */
function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = join(dir, d.name)
    if (d.isDirectory()) return files(p)
    return d.name.includes('-Shiva') ? [] : [relative(DATA, p).split(sep).join('/')]
  })
}

/** Small top-level files first, then the rest in about CHUNK_BYTES each */
function chunks(all) {
  const first = all.filter((f) => !f.includes('/') || f.startsWith('search/') || f.startsWith('collections/'))
  const rest = all.filter((f) => !first.includes(f)).sort()
  const out = [first]
  let cur = [], size = 0
  for (const f of rest) {
    const n = statSync(join(DATA, f)).size
    if (size + n > CHUNK_BYTES && cur.length) { out.push(cur); cur = []; size = 0 }
    cur.push(f); size += n
  }
  if (cur.length) out.push(cur)
  return out
}

const tmp = mkdtempSync(join(tmpdir(), 'movi-data-'))
const env = { ...process.env, GIT_DIR: join(ROOT, '.git'), GIT_WORK_TREE: DATA, GIT_INDEX_FILE: join(tmp, 'index') }
const git = (args, input) => execFileSync('git', args, { cwd: DATA, env, encoding: 'utf8', maxBuffer: 1 << 28, input }).trim()

try {
  const all = files(DATA)
  const parts = chunks(all)
  const manifest = JSON.parse(readFileSync(join(DATA, 'manifest.json'), 'utf8'))
  const label = `Data build ${new Date().toLocaleDateString('en-CA')}: ${all.length.toLocaleString()} files, ${manifest.contentCount?.toLocaleString() ?? '?'} films`
  console.log(`${label}, in ${parts.length} pushes`)

  // Pages settings that live in the repo: the custom domain, and no Jekyll (it would skip some files)
  for (const [name, body] of [['CNAME', `${DOMAIN}\n`], ['.nojekyll', '']]) {
    git(['update-index', '--add', '--cacheinfo', `100644,${git(['hash-object', '-w', '--stdin'], body)},${name}`])
  }

  let parent
  for (const [i, part] of parts.entries()) {
    git(['add', '--force', '--pathspec-from-file=-'], part.join('\n'))
    const tree = git(['write-tree'])
    const msg = i === parts.length - 1 ? label : `${label} (part ${i + 1} of ${parts.length})`
    const commit = git(['commit-tree', tree, '-m', msg, ...(parent ? ['-p', parent] : [])])
    parent = commit
    console.log(`  ${i + 1}/${parts.length}: ${part.length.toLocaleString()} files, commit ${commit.slice(0, 8)}`)
    if (dryRun) continue
    execFileSync('git', ['push', '--force', REMOTE, `${commit}:refs/heads/${UPLOAD_BRANCH}`], { cwd: ROOT, stdio: 'inherit' })
  }
  if (!dryRun) {
    // Everything is uploaded: move the live branch to it and drop the side branch, in one step
    execFileSync('git', ['push', '--force', '--atomic', REMOTE, `${parent}:refs/heads/${BRANCH}`, `:refs/heads/${UPLOAD_BRANCH}`], { cwd: ROOT, stdio: 'inherit' })
  }
  git(['update-ref', 'refs/heads/movi-data', parent])
  console.log(dryRun ? 'Dry run: not pushed.' : `Done. Pages serves it at https://${DOMAIN}/ in a few minutes.`)
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
