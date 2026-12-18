import Foundation
import XCTest
import SepzokStoreReplica

final class CapabilityVerdictVectorsTests: XCTestCase {
  let vectorDigest = "f0f09856bb584ae7e14a0e33f9030516a6302f163840911afcc637cda1423c51"

  func testSharedVectors() throws {
    XCTAssertEqual(vectorDigest.count, 64)
    let url = try XCTUnwrap(
      Bundle.module.url(
        forResource: "conformance-vectors-v2",
        withExtension: "json",
        subdirectory: "Fixtures",
      )
    )
    let data = try Data(contentsOf: url)
    let file = try JSONDecoder().decode(VectorFile.self, from: data)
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
      XCTAssertEqual(code, item.expect, item.id)
    }
  }
}

private struct VectorFile: Decodable {
  let cases: [VectorCase]
}

private struct VectorCase: Decodable {
  let id: String
  let row: VectorRow?
  let ctx: VectorCtx
  let expect: String
}

private struct VectorRow: Decodable {
  let id: String
  let shareClass: String
  let consent: String
  let sessionFreeMethods: [String]
  let delivery: String
  let transport: String
  let route: String
  let blobFields: [VectorBlob]
}

private struct VectorBlob: Decodable {
  let field: String
  let contentType: String
}

private struct VectorCtx: Decodable {
  let role: String
  let inMineCircle: Bool
  let method: String
  let share: VectorShare
  let session: VectorSession?
  let callerPeerOrigin: String
  let moduleInstalled: Bool
  let appDeclared: Bool
}

private struct VectorShare: Decodable {
  let allowCompute: Bool
  let allowSensors: Bool
  let allowSession: Bool
}

private struct VectorSession: Decodable {
  let slot: String
  let consented: Bool
  let closed: Bool
  let peerOrigin: String
}
