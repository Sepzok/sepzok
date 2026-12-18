# Read a top-level string field from the speech engine declaration.
speech_engine_field() {
  local key="$1"
  local root="$2"
  SPEECH_ENGINE_JSON="$root/plugins/ondevice-engine-sherpa/engine.json" \
  SPEECH_ENGINE_KEY="$key" \
  node --input-type=module -e '
import { readFileSync } from "node:fs"
const doc = JSON.parse(readFileSync(process.env.SPEECH_ENGINE_JSON, "utf8"))
const key = process.env.SPEECH_ENGINE_KEY
const value = doc[key]
if (typeof value !== "string" || !value) {
  console.error("engine.json needs " + key)
  process.exit(1)
}
process.stdout.write(value)
'
}
