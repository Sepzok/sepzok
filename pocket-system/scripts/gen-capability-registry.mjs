#!/usr/bin/env node
/**
 * Generate native device-slot tables from registry-v2.json.
 * --check fails when a generated file differs from a fresh render.
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const registryPath = path.join(root, 'plugins/node-mesh/web/capabilityKernel/registry-v2.json')
const vectorsPath = path.join(root, 'plugins/node-mesh/web/capabilityKernel/conformance-vectors-v2.json')

const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'))
const rows = registry.rows

function ktStr(value) {
  return JSON.stringify(value)
}

function kotlin() {
  const body = rows
    .map((row) => {
      const methods = row.sessionFreeMethods.map(ktStr).join(', ')
      const blobs = row.blobFields
        .map((b) => `BlobField(${ktStr(b.field)}, ${ktStr(b.contentType)})`)
        .join(', ')
      return `        CapabilityRow(
            id = ${ktStr(row.id)},
            shareClass = ${ktStr(row.shareClass)},
            consent = ${ktStr(row.consent)},
            sessionFreeMethods = listOf(${methods}),
            delivery = ${ktStr(row.delivery)},
            transport = ${ktStr(row.transport)},
            route = ${ktStr(row.route)},
            blobFields = listOf(${blobs}),
        )`
    })
    .join(',\n')
  return `package app.sepzok.runtime.lan.generated

/** Generated from registry-v2.json. Do not edit. */
data class BlobField(val field: String, val contentType: String)

data class CapabilityRow(
    val id: String,
    val shareClass: String,
    val consent: String,
    val sessionFreeMethods: List<String>,
    val delivery: String,
    val transport: String,
    val route: String,
    val blobFields: List<BlobField>,
)

object CapabilityRegistry {
    val rows: List<CapabilityRow> = listOf(
${body},
    )

    fun row(id: String): CapabilityRow? = rows.find { it.id == id }

    fun idsByShareClass(shareClass: String): List<String> =
        rows.filter { it.shareClass == shareClass }.map { it.id }
}
`
}

function swiftRow(row) {
  const methods = row.sessionFreeMethods.map((m) => ktStr(m)).join(', ')
  const blobs = row.blobFields
    .map((b) => `CapabilityBlobField(field: ${ktStr(b.field)}, contentType: ${ktStr(b.contentType)})`)
    .join(', ')
  return `    CapabilityRegistryRow(
      id: ${ktStr(row.id)},
      shareClass: ${ktStr(row.shareClass)},
      consent: ${ktStr(row.consent)},
      sessionFreeMethods: [${methods}],
      delivery: ${ktStr(row.delivery)},
      transport: ${ktStr(row.transport)},
      route: ${ktStr(row.route)},
      blobFields: [${blobs}]
    )`
}

function swift() {
  return `import Foundation

/// Generated from registry-v2.json. Do not edit.
public struct CapabilityBlobField: Sendable, Equatable {
  public let field: String
  public let contentType: String
  public init(field: String, contentType: String) {
    self.field = field
    self.contentType = contentType
  }
}

public struct CapabilityRegistryRow: Sendable, Equatable {
  public let id: String
  public let shareClass: String
  public let consent: String
  public let sessionFreeMethods: [String]
  public let delivery: String
  public let transport: String
  public let route: String
  public let blobFields: [CapabilityBlobField]
  public init(
    id: String,
    shareClass: String,
    consent: String,
    sessionFreeMethods: [String],
    delivery: String,
    transport: String,
    route: String,
    blobFields: [CapabilityBlobField]
  ) {
    self.id = id
    self.shareClass = shareClass
    self.consent = consent
    self.sessionFreeMethods = sessionFreeMethods
    self.delivery = delivery
    self.transport = transport
    self.route = route
    self.blobFields = blobFields
  }
}

public enum CapabilityRegistry {
  public static let rows: [CapabilityRegistryRow] = [
${rows.map(swiftRow).join(',\n')}
  ]

  public static func row(id: String) -> CapabilityRegistryRow? {
    rows.first { $0.id == id }
  }

  public static func ids(shareClass: String) -> [String] {
    rows.filter { $0.shareClass == shareClass }.map { $0.id }
  }
}
`
}

const outputs = [
  {
    file: 'plugins/node-mesh/android/src/main/kotlin/app/sepzok/runtime/lan/generated/CapabilityRegistry.kt',
    text: kotlin(),
  },
  {
    file: 'plugins/node-mesh/ios/CapabilityRegistry.swift',
    text: swift(),
  },
  {
    file: 'apps/macos-store/Sources/SepzokStoreReplica/CapabilityRegistry.swift',
    text: swift(),
  },
]

const vectorCopies = [
  'plugins/node-mesh/android/src/test/resources/conformance-vectors-v2.json',
  'apps/macos-store/Tests/SepzokStoreCoreTests/Fixtures/conformance-vectors-v2.json',
  'plugins/node-mesh/verdict/Fixtures/conformance-vectors-v2.json',
]

const check = process.argv.includes('--check')
let dirty = false
const vectorsText = fs.readFileSync(vectorsPath, 'utf8')

function writeOrCheck(rel, text) {
  const full = path.join(root, rel)
  fs.mkdirSync(path.dirname(full), { recursive: true })
  if (check) {
    const cur = fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : ''
    if (cur !== text) {
      console.error(`gen-capability-registry: stale ${rel}`)
      dirty = true
    }
    return
  }
  fs.writeFileSync(full, text)
}

for (const out of outputs) writeOrCheck(out.file, out.text)
for (const rel of vectorCopies) writeOrCheck(rel, vectorsText)

const digest = createHash('sha256').update(vectorsText).digest('hex')
const digestRel = 'plugins/node-mesh/web/capabilityKernel/conformance-vectors-v2.sha256'
writeOrCheck(digestRel, `${digest}\n`)

if (dirty) process.exit(1)
if (!check) console.log(`gen-capability-registry: wrote ${outputs.length} tables, vectors ${digest.slice(0, 12)}`)
