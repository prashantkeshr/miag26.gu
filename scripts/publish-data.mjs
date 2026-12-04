// Publish public/data to the `data` branch as one commit with no parent, replacing whatever was there.
// The site's JSON (~450 MB) lives only on that branch, so rebuilding data never grows main's history;
// the deploy workflow checks out `data` into public/data before building.
//
//   node scripts/publish-data.mjs            commit and force-push
//   node scripts/publish-data.mjs --dry-run  commit locally (refs/heads/data) without pushing
//
// A data-only update doesn't deploy by itself (pushes to `data` run no workflow): push main, or run
// the "Deploy to GitHub Pages" workflow from the Actions tab (or `gh workflow run deploy.yml`).
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const DATA = join(ROOT, 'public', 'data')
const BRANCH = 'data'
const dryRun = process.argv.includes('--dry-run')

if (!existsSync(join(DATA, 'search', 'core.json'))) {
  console.error(`No data at ${DATA}. Run data-builder/compile_frontend_data.py --top 50000 first.`)
  process.exit(1)
}

const tmp = mkdtempSync(join(tmpdir(), 'movi-data-'))
// A throwaway index whose work tree is public/data, so the branch holds the data at its root
const env = { ...process.env, GIT_DIR: join(ROOT, '.git'), GIT_WORK_TREE: DATA, GIT_INDEX_FILE: join(tmp, 'index') }
const git = (...args) => execFileSync('git', args, { cwd: DATA, env, encoding: 'utf8', maxBuffer: 1 << 28 }).trim()

try {
  console.log('Hashing public/data…')
  git('add', '--all', '--force', '.')
  const tree = git('write-tree')
  const files = git('ls-files').split('\n').length
  const manifest = existsSync(join(DATA, 'manifest.json')) ? JSON.parse(readFileSync(join(DATA, 'manifest.json'), 'utf8')) : {}
  const films = manifest.contentCount
  const message = `Data build ${new Date().toLocaleDateString('en-CA')}: ${files.toLocaleString()} files${films ? `, ${films.toLocaleString()} films` : ''}`
  const commit = git('commit-tree', tree, '-m', message)
  git('update-ref', `refs/heads/${BRANCH}`, commit)
  console.log(`${message}\n  commit ${commit}`)
  if (dryRun) {
    console.log('Dry run: not pushed.')
  } else {
    console.log(`Pushing to origin/${BRANCH} (replaces the previous data build)…`)
    execFileSync('git', ['push', '--force', 'origin', `${commit}:refs/heads/${BRANCH}`], { cwd: ROOT, stdio: 'inherit' })
    console.log('Done. Deploy: push main, or run the "Deploy to GitHub Pages" workflow.')
  }
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
