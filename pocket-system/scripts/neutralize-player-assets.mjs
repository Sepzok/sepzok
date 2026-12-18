import { neutralizePublisherTree } from './lib/player-publisher-copy.mjs'

const root = process.argv[2]
if (!root) {
  console.error('usage: neutralize-player-assets.mjs <assets dir>')
  process.exit(1)
}
neutralizePublisherTree(root)
