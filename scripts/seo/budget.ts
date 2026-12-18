// GitHub Pages sites must stay under 1 GB. The JSON is on its own site (data.movi.guru), so this budget is for pages.
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

export class Budget {
  private groups = new Map<string, { pages: number; bytes: number }>()
  private added = 0
  private readonly limitBytes: number
  private readonly usedBytes: number

  constructor(limitBytes: number, usedBytes: number) {
    this.limitBytes = limitBytes
    this.usedBytes = usedBytes
  }

  /** Whether a file of this size still fits */
  fits(bytes: number): boolean {
    return this.usedBytes + this.added + bytes <= this.limitBytes
  }

  add(group: string, bytes: number): void {
    const g = this.groups.get(group) ?? { pages: 0, bytes: 0 }
    g.pages++
    g.bytes += bytes
    this.groups.set(group, g)
    this.added += bytes
  }

  get total(): number {
    return this.usedBytes + this.added
  }

  report(): string {
    const mb = (n: number) => `${Math.round(n / 10_000) / 100} MB`
    const lines = [...this.groups].map(([name, g]) => `  ${name}: ${g.pages} page${g.pages === 1 ? '' : 's'}, ${mb(g.bytes)}`)
    return [...lines, `  total site: ${mb(this.total)} of ${mb(this.limitBytes)}`].join('\n')
  }
}

/** Bytes in every file under a folder */
export function dirSize(dir: string): number {
  let total = 0
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    total += e.isDirectory() ? dirSize(p) : statSync(p).size
  }
  return total
}
