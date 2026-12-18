export const HOSTED_ASSET_KIT_HOST_BASE: string
export const HOSTED_ASSET_KIT_WORKSPACE: Record<string, string>

export function normalizeWorkspaceAssetPath(src: string): string
export function isAppTestAssetPath(path: string): boolean
export function stripModuleSyntax(js: string): string
export function escapeScriptForHtmlEmbed(body: string): string
export function escapeHtmlAttr(value: string): string
export function hostedScriptSrcForWorkspacePath(path: string, body?: string): string | null
export function embedWorkspaceScript(path: string, body: string): string
export function removeAssetTags(html: string, paths: string[]): string
export function isRuntimeExternalAssetUrl(src: string): boolean
export function normalizeWorkspaceRefPath(src: string): string
export type UnresolvedWorkspaceRefKind = 'missing' | 'media' | 'page'
export interface UnresolvedWorkspaceRef {
  kind: UnresolvedWorkspaceRefKind
  path: string
}
export function listUnresolvedWorkspaceRefs(
  html: string,
  files: Record<string, string>,
): UnresolvedWorkspaceRef[]
export function stripUnresolvedRelativeAssetTags(html: string): string
export function orderJsFilesForInline(
  html: string,
  jsFiles: Array<[string, string]>,
): Array<[string, string]>
export function appendBeforeBodyClose(html: string, chunk: string): string
export function assembleAppHtml(
  files: Record<string, string>,
  entry?: string,
): string
export function getAssembleWorkspaceJs(): string
