import Foundation

/// Pure helpers for macOS speech probe / stream contract (shared with SpeechRecordCore).
public enum SpeechRecordProbeMath {
  public static let lengths = [256, 512, 1024, 2048]
  public static let barCounts = [16, 32, 64]
  public static let hopMsAllow = [20, 40, 60]

  public static func clamp(_ value: Int, _ allow: [Int], _ fallback: Int) -> Int {
    guard let first = allow.first else { return fallback }
    var best = first
    var bestDist = abs(value - best)
    for v in allow.dropFirst() {
      let d = abs(value - v)
      if d < bestDist {
        best = v
        bestDist = d
      }
    }
    return best
  }

  /// Drop intermediate hops when several are buffered; emit only the latest.
  public static func drainStreamHops(
    pendingSamples: Int,
    hopSamples: Int
  ) -> (emitted: Int, dropped: Int, remaining: Int) {
    let need = max(1, hopSamples)
    var pending = max(0, pendingSamples)
    var emitted = 0
    var dropped = 0
    while pending >= need {
      pending -= need
      if pending >= need {
        dropped += 1
      } else {
        emitted += 1
      }
    }
    return (emitted, dropped, pending)
  }

  public static func samplesPerHop(sampleRate: Int, hopMs: Int) -> Int {
    max(1, (sampleRate * hopMs) / 1000)
  }
}
