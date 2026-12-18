import Foundation
#if canImport(Darwin)
import Darwin
#endif

public enum LanAddress {
  /// One IPv4 row from getifaddrs (or a test fixture).
  public struct Candidate: Equatable, Sendable {
    public var name: String
    public var host: String
    public var up: Bool
    public var loopback: Bool
    public var pointToPoint: Bool

    public init(
      name: String,
      host: String,
      up: Bool = true,
      loopback: Bool = false,
      pointToPoint: Bool = false
    ) {
      self.name = name
      self.host = host
      self.up = up
      self.loopback = loopback
      self.pointToPoint = pointToPoint
    }
  }

  /// First non-loopback IPv4 suitable for LAN advertise.
  public static func firstIPv4() -> String? {
    pickIPv4(from: listCandidates())
  }

  /// Whether `host` is currently assigned to a usable (non-PTP) local interface.
  public static func isCurrentLocalHost(_ host: String) -> Bool {
    let h = host.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !h.isEmpty, h != "127.0.0.1" else { return h == "127.0.0.1" }
    return listCandidates().contains { c in
      c.up && !c.loopback && !c.pointToPoint && c.host == h && isAdvertisable(c.host)
    }
  }

  /// Prefer Wi‑Fi/Ethernet (`en*`) RFC1918; skip VPN PTP / 198.18 CGNAT.
  public static func pickIPv4(from candidates: [Candidate]) -> String? {
    let usable = candidates.filter { c in
      c.up && !c.loopback && !c.pointToPoint && isAdvertisable(c.host)
    }
    guard !usable.isEmpty else { return nil }
    let ranked = usable.sorted { a, b in
      let sa = score(a)
      let sb = score(b)
      if sa != sb { return sa > sb }
      return a.name < b.name
    }
    return ranked.first?.host
  }

  private static func isAdvertisable(_ host: String) -> Bool {
    if host.hasPrefix("169.254.") { return false }
    if host == "127.0.0.1" { return false }
    // Common local VPN / proxy CGNAT (Clash, Surge, etc.) — not reachable from phones.
    if host.hasPrefix("198.18.") || host.hasPrefix("198.19.") { return false }
    return true
  }

  private static func score(_ c: Candidate) -> Int {
    var s = 0
    if c.name.hasPrefix("en") { s += 100 }
    if isRfc1918(c.host) { s += 50 }
    return s
  }

  private static func isRfc1918(_ host: String) -> Bool {
    if host.hasPrefix("10.") { return true }
    if host.hasPrefix("192.168.") { return true }
    if host.hasPrefix("172.") {
      let parts = host.split(separator: ".")
      guard parts.count >= 2, let second = Int(parts[1]) else { return false }
      return (16...31).contains(second)
    }
    return false
  }

  private static func listCandidates() -> [Candidate] {
    var ifaddr: UnsafeMutablePointer<ifaddrs>?
    guard getifaddrs(&ifaddr) == 0, let first = ifaddr else { return [] }
    defer { freeifaddrs(ifaddr) }
    var out: [Candidate] = []
    var ptr: UnsafeMutablePointer<ifaddrs>? = first
    while let iface = ptr {
      defer { ptr = iface.pointee.ifa_next }
      let flags = Int32(iface.pointee.ifa_flags)
      guard let addr = iface.pointee.ifa_addr, addr.pointee.sa_family == UInt8(AF_INET) else {
        continue
      }
      var hostname = [CChar](repeating: 0, count: Int(NI_MAXHOST))
      let err = getnameinfo(
        addr,
        socklen_t(addr.pointee.sa_len),
        &hostname,
        socklen_t(hostname.count),
        nil,
        0,
        NI_NUMERICHOST
      )
      guard err == 0 else { continue }
      let name = iface.pointee.ifa_name.map { String(cString: $0) } ?? ""
      out.append(
        Candidate(
          name: name,
          host: String(cString: hostname),
          up: (flags & IFF_UP) != 0,
          loopback: (flags & IFF_LOOPBACK) != 0,
          pointToPoint: (flags & IFF_POINTOPOINT) != 0
        )
      )
    }
    return out
  }
}
