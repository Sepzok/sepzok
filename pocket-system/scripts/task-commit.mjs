#!/usr/bin/env node
// A local review receipt, not a staging area. Run at the root of the target repo.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync,
  realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

function git(...args) {
  return execFileSync('git', ['--literal-pathspecs', ...args], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'],
  })
}

function names(...args) {
  return git(...args).split('\0').filter(Boolean)
}

function snapshot(path) {
  if (!path || path.split('/').some(part => ['', '.', '..', '.git'].includes(part)) ||
      /[\r\n\\]/.test(path)) throw Error('Expected a literal repository-relative file: ' + path)
  const parent = dirname(resolve(path))
  if (existsSync(parent) && realpathSync(parent) !== parent) throw Error('Linked parent: ' + path)
  const stat = lstatSync(path, { throwIfNoEntry: false })
  if (!stat) return 'deleted'
  if (stat.isSymbolicLink()) return 'link:' + createHash('sha256').update(readlinkSync(path)).digest('hex')
  if (!stat.isFile()) throw Error('Expected a file: ' + path)
  return (stat.mode & 0o111) + ':' + createHash('sha256').update(readFileSync(path)).digest('hex')
}

function tree(paths) {
  const entries = names('ls-tree', '-z', 'HEAD', '--', ...paths)
  return new Map(entries.map(entry => {
    const tab = entry.indexOf('\t')
    return [entry.slice(tab + 1), entry.slice(0, tab)]
  }))
}

function inspect(record, branch) {
  if (record.branch !== branch) throw Error('Different branch: ' + record.branch)
  const paths = record.files.map(f => f.path)
  const base = tree(paths)
  const dirty = new Set(names('diff', '--no-renames', '--name-only', '-z', 'HEAD', '--', ...paths))
  const fresh = names('ls-files', '-oz', '--exclude-standard', '--', ...paths)
  if (fresh.some(path => !paths.includes(path))) throw Error('List individual files, not directories')
  const staged = names('diff', '--cached', '--no-renames', '--name-only', '-z')
  const work = new Set(names('diff', '--no-renames', '--name-only', '-z', '--', ...paths))
  const blocked = []
  const pending = []
  for (const f of record.files) {
    if (snapshot(f.path) !== f.digest) blocked.push('changed: ' + f.path)
    else if (staged.includes(f.path) && work.has(f.path)) blocked.push('partial staging: ' + f.path)
    else if (dirty.has(f.path) || fresh.includes(f.path)) {
      if ((base.get(f.path) ?? '') !== f.base) blocked.push('new base: ' + f.path)
      pending.push(f.path)
    } else if ((base.get(f.path) ?? '') === f.base) {
      blocked.push('no tracked change: ' + f.path)
    }
  }
  if (fresh.length && staged.some(p => !paths.includes(p))) {
    blocked.push('unrelated staged paths prevent intent-to-add: ' + fresh.join(', '))
  }
  return { blocked, pending, fresh }
}

function main([op, id, sep, ...paths]) {
  if (git('rev-parse', '--show-prefix').trim() || process.env.GIT_INDEX_FILE) {
    throw Error('Use the repository root and its normal index')
  }
  const branch = git('symbolic-ref', '--short', 'HEAD').trim()
  const dir = join(git('rev-parse', '--absolute-git-dir').trim(), 'sepzok-tasks')
  const read = file => JSON.parse(readFileSync(file, 'utf8'))
  if (op === 'list') {
    if (!existsSync(dir)) return
    for (const file of readdirSync(dir).filter(f => f.endsWith('.json'))) {
      const record = read(join(dir, file))
      console.log(file.slice(0, -5), record.files.map(f => f.path))
      try { console.log(inspect(record, branch)) } catch (e) { console.log(e.message) }
    }
    return
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(id ?? '') || !['prepare','refresh','commit'].includes(op)) {
    throw Error('Usage: prepare <id> -- <files...> | refresh <id> | list | commit <id> < message')
  }
  const file = join(dir, id + '.json')
  if (op === 'prepare' || op === 'refresh') {
    if (op === 'refresh') {
      const previous = read(file)
      if (previous.branch !== branch || sep) throw Error('Refresh on the same branch without extra paths')
      const files = previous.files.map(f => f.path)
      const changed = names('diff', '--no-renames', '--name-only', '-z', 'HEAD', '--', ...files)
      const added = names('ls-files', '-oz', '--exclude-standard', '--', ...files)
      paths = files.filter(path => changed.includes(path) || added.includes(path))
      if (!paths.length) throw Error('No pending paths. Check the existing receipt before retiring it.')
    } else if (sep !== '--' || !paths.length || new Set(paths).size !== paths.length) {
      throw Error('List each file exactly once after --')
    }
    const files = paths.map(path => ({ path, digest: snapshot(path) }))
    const base = tree(paths)
    for (const f of files) f.base = base.get(f.path) ?? ''
    const record = { branch, files }
    const state = inspect(record, branch)
    if (state.blocked.some(b => b.startsWith('no tracked change:'))) throw Error(state.blocked.join('\n'))
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    const out = op === 'refresh' ? file + '.' + process.pid : file
    writeFileSync(out, JSON.stringify(record), { flag: 'wx', mode: 0o600 })
    if (out !== file) renameSync(out, file)
    console.log(id, state)
    return
  }
  if (sep || process.stdin.isTTY) throw Error('Supply a commit message on stdin')
  const message = readFileSync(0)
  if (!message.toString().trim()) throw Error('Empty commit message')
  const record = read(file)
  const check = () => {
    const state = inspect(record, branch)
    if (state.blocked.length) throw Error(state.blocked.join('\n'))
    if (git('symbolic-ref', '--short', 'HEAD').trim() !== branch) throw Error('Branch changed')
    return state
  }
  const { fresh } = check()
  if (fresh.length) git('add', '--intent-to-add', '--', ...fresh)
  const { pending } = check()
  if (pending.length) {
    execFileSync('git', ['--literal-pathspecs', 'commit', '--only', '-F', '-', '--', ...pending],
      { input: message, stdio: ['pipe', 'inherit', 'inherit'] })
  } else console.log('Already committed by another session')
  if (check().pending.length) throw Error('Work remains after commit')
  unlinkSync(file)
}

try { main(process.argv.slice(2)) } catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
