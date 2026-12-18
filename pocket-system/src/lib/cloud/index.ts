/**
 * Boundary for Sepzok-operated online (L2) features.
 * See docs/LOCAL_VS_CLOUD.md.
 *
 * Default export surface is the OSS stub. Commercial builds swap `./stub.ts`
 * for `./commercial/index.ts` via Vite plugin (not a fragile path alias).
 */

export * from './stub.ts'
