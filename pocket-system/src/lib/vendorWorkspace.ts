import { existsSync, lstatSync, realpathSync } from 'node:fs'

/** Sibling `../sepzok-draw` / `../sepzok-voxel` may be absent or a symlink to vendor/. Never a second clone. */
export function assertSiblingNotAClone(
  siblingDir: string,
  vendorDir: string,
  label: string,
): void {
  if (!existsSync(siblingDir)) return
  const st = lstatSync(siblingDir)
  if (!st.isSymbolicLink()) {
    throw new Error(
      `${label}: ${siblingDir} is a second clone. Replace it with a symlink to ${vendorDir}.`,
    )
  }
  if (realpathSync(siblingDir) !== realpathSync(vendorDir)) {
    throw new Error(`${label}: ${siblingDir} must resolve to ${vendorDir}.`)
  }
}
