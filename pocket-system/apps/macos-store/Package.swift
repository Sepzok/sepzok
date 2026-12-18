// swift-tools-version: 5.9
import Foundation
import PackageDescription

let packageRoot = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
let channelFile = packageRoot.appendingPathComponent("Generated/active-channel.txt")
guard let channelText = try? String(contentsOf: channelFile, encoding: .utf8) else {
  fatalError("missing Generated/active-channel.txt; run npm run build:macos -- <macos-channel>")
}
let channel = channelText.trimmingCharacters(in: .whitespacesAndNewlines)
let targetPath = "Generated/targets/\(channel)"
guard FileManager.default.fileExists(atPath: packageRoot.appendingPathComponent(targetPath).path) else {
  fatalError("missing \(targetPath); run node packages/plugin-tools/generate-apple.mjs")
}
let infoPlist = "Generated/active-Info.plist"
guard FileManager.default.fileExists(atPath: packageRoot.appendingPathComponent(infoPlist).path) else {
  fatalError("missing \(infoPlist); run node packages/plugin-tools/generate-apple.mjs")
}

let package = Package(
  name: "SepzokStore",
  platforms: [.macOS(.v13)],
  products: [
    .executable(name: "SepzokStore", targets: ["SepzokStore"]),
    .executable(name: "SepzokStoreHeadless", targets: ["SepzokStoreHeadless"]),
    .library(name: "SepzokStoreCore", targets: ["SepzokStoreCore"]),
    .library(name: "SepzokStoreReplica", targets: ["SepzokStoreReplica"]),
  ],
  targets: [
    .target(
      name: "SepzokStoreCore",
      path: "Sources/SepzokStoreCore"
    ),
    .target(
      name: "SepzokStoreReplica",
      dependencies: ["SepzokStoreCore"],
      path: "Sources/SepzokStoreReplica"
    ),
    .executableTarget(
      name: "SepzokStore",
      dependencies: ["SepzokStoreCore"],
      path: targetPath,
      resources: [
        .copy("www"),
      ],
      swiftSettings: [
        .unsafeFlags(["-parse-as-library"]),
      ],
      linkerSettings: [
        .unsafeFlags([
          "-Xlinker", "-sectcreate",
          "-Xlinker", "__TEXT",
          "-Xlinker", "__info_plist",
          "-Xlinker", infoPlist,
        ]),
      ]
    ),
    .executableTarget(
      name: "SepzokStoreHeadless",
      dependencies: ["SepzokStoreReplica"],
      path: "Sources/SepzokStoreHeadless"
    ),
    .testTarget(
      name: "SepzokStoreCoreTests",
      dependencies: ["SepzokStoreCore", "SepzokStoreReplica"],
      path: "Tests/SepzokStoreCoreTests",
      resources: [
        .copy("Fixtures"),
      ]
    ),
  ]
)
