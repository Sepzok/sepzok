import Foundation

let vectorDigest = "f0f09856bb584ae7e14a0e33f9030516a6302f163840911afcc637cda1423c51"

struct VectorFile: Decodable {
  let cases: [VectorCase]
}

struct VectorCase: Decodable {
  let id: String
  let row: VectorRow?
  let ctx: VectorCtx
  let expect: String
}

struct VectorRow: Decodable {
  let id: String
  let shareClass: String
  let consent: String
  let sessionFreeMethods: [String]
  let delivery: String
  let transport: String
  let route: String
  let blobFields: [VectorBlob]
}

struct VectorBlob: Decodable {
  let field: String
  let contentType: String
}

struct VectorCtx: Decodable {
  let role: String
  let inMineCircle: Bool
  let method: String
  let share: VectorShare
  let session: VectorSession?
  let callerPeerOrigin: String
  let moduleInstalled: Bool
  let appDeclared: Bool
}

struct VectorShare: Decodable {
  let allowCompute: Bool
  let allowSensors: Bool
  let allowSession: Bool
}

struct VectorSession: Decodable {
  let slot: String
  let consented: Bool
  let closed: Bool
  let peerOrigin: String
}

let path = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : ""
guard !path.isEmpty else {
  fputs("usage: mesh-verdict <vectors.json>\n", stderr)
  exit(2)
}
let data = try Data(contentsOf: URL(fileURLWithPath: path))
let file = try JSONDecoder().decode(VectorFile.self, from: data)
var failed = 0
for item in file.cases {
  let row = item.row.map { raw in
    CapabilityRegistryRow(
      id: raw.id,
      shareClass: raw.shareClass,
      consent: raw.consent,
      sessionFreeMethods: raw.sessionFreeMethods,
      delivery: raw.delivery,
      transport: raw.transport,
      route: raw.route,
      blobFields: raw.blobFields.map {
        CapabilityBlobField(field: $0.field, contentType: $0.contentType)
      }
    )
  }
  let session = item.ctx.session
  let code = CapabilityVerdict.verdict(
    row: row,
    role: item.ctx.role,
    inMineCircle: item.ctx.inMineCircle,
    method: item.ctx.method,
    allowCompute: item.ctx.share.allowCompute,
    allowSensors: item.ctx.share.allowSensors,
    allowSession: item.ctx.share.allowSession,
    hasSession: session != nil,
    sessionSlot: session?.slot ?? "",
    sessionConsented: session?.consented == true,
    sessionClosed: session?.closed == true,
    sessionPeerOrigin: session?.peerOrigin ?? "",
    callerPeerOrigin: item.ctx.callerPeerOrigin,
    moduleInstalled: item.ctx.moduleInstalled,
    appDeclared: item.ctx.appDeclared
  )
  if code != item.expect {
    fputs("\(item.id): got \(code) expected \(item.expect)\n", stderr)
    failed += 1
  }
}
if vectorDigest.count != 64 { fputs("vector digest length\n", stderr); exit(1) }
if failed > 0 { exit(1) }
print("ok \(file.cases.count)")
