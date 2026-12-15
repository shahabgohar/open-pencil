import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'

import type { TSESTree } from '@typescript-eslint/utils'

export function normalizedPath(path: string): string {
  return path.replaceAll('\\', '/')
}

/** The repository the rules run in, found by its lockfile from this file. */
function findRepositoryRoot(): string | null {
  for (let dir = import.meta.dirname; ; dir = dirname(dir)) {
    if (existsSync(join(dir, 'bun.lock'))) return dir
    if (dirname(dir) === dir) return null
  }
}

let knownRoot: string | null | undefined

/** `findRepositoryRoot`, looked up once: rules ask for it on every file. */
export function repositoryRoot(): string | null {
  if (knownRoot === undefined) knownRoot = findRepositoryRoot()
  return knownRoot
}

/**
 * `file`'s path from `root` with a leading `/`, such as `/tests/app/tabs.test.ts`, or `file`
 * itself when it lies outside `root`. Rules look for folders such as `/src/` and `/tests/` in
 * this path, so the folders a checkout sits in never count: in `~/src/open-pencil`, every file
 * would otherwise be under `/src/`.
 */
export function repositoryPath(file: string, root: string | null): string {
  if (!root) return file
  const prefix = normalizedPath(root).replace(/\/+$/, '')
  return file.startsWith(`${prefix}/`) ? file.slice(prefix.length) : file
}

export interface FilenameContext {
  filename?: string
  physicalFilename?: string
  getFilename?: () => string
}

/** Where the linted file is on disk, for reading it or what lies beside it. */
export function physicalFilename(context: FilenameContext): string {
  return normalizedPath(
    context.physicalFilename ?? context.filename ?? context.getFilename?.() ?? ''
  )
}

/**
 * Where the linted file is in the repository (`repositoryPath`): what rules decide where they
 * apply by. Read the file itself, or what lies beside it, from `physicalFilename`.
 */
export function normalizedFilename(context: FilenameContext): string {
  return repositoryPath(physicalFilename(context), repositoryRoot())
}

export function staticPropertyName(
  property: TSESTree.Expression | TSESTree.PrivateIdentifier
): string | null {
  if (property.type === 'Identifier') return property.name
  if (property.type === 'Literal' && typeof property.value === 'string') return property.value
  return null
}

export function importSource(
  node: TSESTree.ImportDeclaration | TSESTree.ExportAllDeclaration | TSESTree.ExportNamedDeclaration
): string | null {
  return typeof node.source?.value === 'string' ? node.source.value : null
}

/** The module an inline `import()` names, when it is a string or a template without expressions. */
export function inlineImportSource(node: TSESTree.ImportExpression): string | null {
  const { source } = node
  if (source.type === 'Literal') return typeof source.value === 'string' ? source.value : null
  if (source.type === 'TemplateLiteral' && source.expressions.length === 0) {
    return source.quasis[0]?.value.cooked ?? null
  }
  return null
}
