import ExpoModulesCore
import MetricKit

/// iOS's own crash and hang reports, through Apple's MetricKit (K-1434, ADR-230 #11): no third-party SDK, nothing leaves the
/// phone but what our JavaScript sends to our own server. iOS hands a diagnostic over on a later launch (MXMetricManager); this
/// keeps only its shape — crash or hang, when, the Mach exception type and signal numbers, and up to ten frames of the thread
/// it blames as binary name and offset (what a dSYM turns back into a line) — in a small file, until JS takes them.
public class MetricDiagnosticsModule: Module {
  private let subscriber = Subscriber()

  public func definition() -> ModuleDefinition {
    Name("MetricDiagnostics")

    OnCreate {
      MXMetricManager.shared.add(self.subscriber)
      // What iOS already had for this app before we subscribed, this launch.
      Subscriber.keep(MXMetricManager.shared.pastDiagnosticPayloads)
    }

    OnDestroy {
      MXMetricManager.shared.remove(self.subscriber)
    }

    /// The reports kept since the last call, as JSON strings; the file is emptied.
    Function("takePending") { () -> [String] in
      Subscriber.take()
    }
  }
}

final class Subscriber: NSObject, MXMetricManagerSubscriber {
  private static let lock = NSLock()
  private static let maxKept = 20
  private static let maxFrames = 10

  func didReceive(_ payloads: [MXDiagnosticPayload]) {
    Subscriber.keep(payloads)
  }

  static func keep(_ payloads: [MXDiagnosticPayload]) {
    var reports: [[String: Any]] = []
    let formatter = ISO8601DateFormatter()
    for payload in payloads {
      let at = formatter.string(from: payload.timeStampEnd)
      for crash in payload.crashDiagnostics ?? [] {
        var report: [String: Any] = ["kind": "crash", "at": at, "frames": frames(crash.callStackTree)]
        if let type = crash.exceptionType { report["exceptionType"] = type.intValue }
        if let signal = crash.signal { report["signal"] = signal.intValue }
        reports.append(report)
      }
      for hang in payload.hangDiagnostics ?? [] {
        reports.append(["kind": "hang", "at": at, "frames": frames(hang.callStackTree)])
      }
    }
    guard !reports.isEmpty else { return }
    lock.lock()
    defer { lock.unlock() }
    var kept = read()
    for report in reports {
      if let data = try? JSONSerialization.data(withJSONObject: report), let text = String(data: data, encoding: .utf8) {
        kept.append(text)
      }
    }
    write(Array(kept.suffix(maxKept)))
  }

  static func take() -> [String] {
    lock.lock()
    defer { lock.unlock() }
    let kept = read()
    write([])
    return kept
  }

  /// The blamed thread's frames from the top, as binary name and offset into its text segment; never a symbol, never memory.
  private static func frames(_ tree: MXCallStackTree) -> [[String: Any]] {
    guard let root = try? JSONSerialization.jsonObject(with: tree.jsonRepresentation()) as? [String: Any],
          let stacks = root["callStacks"] as? [[String: Any]] else { return [] }
    let stack = stacks.first(where: { ($0["threadAttributed"] as? Bool) == true }) ?? stacks.first
    var frame = (stack?["callStackRootFrames"] as? [[String: Any]])?.first
    var out: [[String: Any]] = []
    while let current = frame, out.count < maxFrames {
      if let binary = current["binaryName"] as? String, let offset = current["offsetIntoBinaryTextSegment"] as? Int {
        out.append(["binary": binary, "offset": offset])
      }
      frame = (current["subFrames"] as? [[String: Any]])?.first
    }
    return out
  }

  private static var file: URL? {
    FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first?.appendingPathComponent("metric-diagnostics.json")
  }

  private static func read() -> [String] {
    guard let file = file, let data = try? Data(contentsOf: file),
          let list = try? JSONSerialization.jsonObject(with: data) as? [String] else { return [] }
    return list
  }

  private static func write(_ list: [String]) {
    guard let file = file, let data = try? JSONSerialization.data(withJSONObject: list) else { return }
    try? data.write(to: file, options: .atomic)
  }
}
