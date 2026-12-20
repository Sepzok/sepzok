import Foundation

/// Allowlisted session.data verbs → loopback dsh-session-data (mirrors TS / Kotlin).
public enum SessionDataHttp {
  public static let base = "http://127.0.0.1:4531"
  public static let groupRead = "base.group_session_read"
  public static let groupWrite = "base.group_session_write"

  private static let readVerbs: Set<String> = ["search", "read", "listSpaces"]
  private static let writeVerbs: Set<String> = ["create", "write", "unlink", "ensureIdentity"]
  private static let rejected: Set<String> = [
    "modules.install", "modules.uninstall", "tasks.start", "tasks.stop", "views.write", "menus.write",
  ]

  public struct SpaceRow: Sendable {
    public let id: String
    public let name: String
  }

  /// Owner-side space list (never returned wholesale to peers).
  public static func listSpaceRows() -> [SpaceRow] {
    guard let env = try? getJSON(path: "/v1/spaces", headers: [:]),
          env["ok"] as? Bool == true,
          let body = env["body"] as? [String: Any],
          let arr = body["spaces"] as? [[String: Any]]
    else { return [] }
    var out: [SpaceRow] = []
    for row in arr {
      let id = String(row["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      guard !id.isEmpty else { continue }
      let nameRaw = String(row["name"] as? String ?? row["title"] as? String ?? id)
        .trimmingCharacters(in: .whitespacesAndNewlines)
      out.append(SpaceRow(id: id, name: nameRaw.isEmpty ? id : nameRaw))
    }
    return out
  }

  public static func probeHealth(requireRecordV1: Bool = false) -> Bool {
    guard let url = URL(string: "\(base)/health") else { return false }
    var req = URLRequest(url: url)
    req.httpMethod = "GET"
    req.timeoutInterval = 0.8
    let sem = DispatchSemaphore(value: 0)
    var ok = false
    URLSession.shared.dataTask(with: req) { data, response, _ in
      defer { sem.signal() }
      guard let http = response as? HTTPURLResponse, (200 ... 299).contains(http.statusCode),
            let data,
            let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
      else { return }
      ok = obj["ok"] as? Bool == true && String(describing: obj["apiVersion"] ?? "") == "0.2"
        && (!requireRecordV1 || obj["recordContractVersion"] as? Int == 1)
    }.resume()
    _ = sem.wait(timeout: .now() + 1.0)
    return ok
  }

  public static func dispatch(method: String, body: [String: Any]) -> [String: Any] {
    let modern = body["recordContractVersion"] as? Int == 1 || body["ifRevision"] != nil
    let route = modern ? "/v1/records-v1/models" : "/v1/models"
    let expected = (body["ifRevision"] as? String ?? "").addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? ""
    let condition = modern ? "?ifRevision=" + expected : ""
    let verb = method.trimmingCharacters(in: .whitespacesAndNewlines)
    if rejected.contains(verb) || verb.contains("/") {
      return fail(403, "verb_rejected", "不允许的操作")
    }
    if !readVerbs.contains(verb), !writeVerbs.contains(verb) {
      return fail(400, "verb_unknown", "未知操作")
    }
    let allowWrite = body["allowWrite"] as? Bool == true
    if writeVerbs.contains(verb), verb != "ensureIdentity", !allowWrite {
      return fail(403, "write_denied", "没有修改授权")
    }
    let callerId = String(body["callerId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    let callerName = String(body["callerName"] as? String ?? callerId).trimmingCharacters(in: .whitespacesAndNewlines)
    let headerName = headerName(callerName, fallbackId: callerId)
    do {
      try assertSafeId(callerId, label: "调用方")
      if callerId == "admin" { return fail(403, "bad_caller", "调用方不能是管理员身份") }
    } catch {
      return fail(400, "bad_id", error.localizedDescription)
    }

    do {
      switch verb {
      case "listSpaces":
        return try getJSON(path: "/v1/spaces", headers: [:])
      case "ensureIdentity":
        let spaceId = String(body["spaceId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        try assertSafeId(spaceId, label: "空间")
        var groups: [String] = [groupRead]
        if allowWrite { groups.append(groupWrite) }
        return try postJSON(
          path: "/v1/users/ensure",
          headers: [
            "x-space-id": spaceId,
            "x-user-id": "admin",
            "x-user-name": "admin",
          ],
          body: [
            "id": callerId,
            "name": callerName.isEmpty ? callerId : callerName,
            "groupIds": groups,
            "preserveWriteGroup": !allowWrite,
          ]
        )
      case "search":
        let spaceId = String(body["spaceId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let model = String(body["model"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        try assertSafeId(spaceId, label: "空间")
        try assertSafeId(model, label: "模型")
        var q: [String: String] = [:]
        if let domain = body["domain"], !(domain is NSNull) {
          let terms: Any
          if let map = domain as? [String: Any] {
            terms = map.map { [$0.key, "=", $0.value] as [Any] }
          } else if let array = domain as? [Any] {
            terms = array
          } else { return fail(400, "store_schema_mismatch", "查询条件无效") }
          q["domain"] = String(decoding: try JSONSerialization.data(withJSONObject: terms), as: UTF8.self)
        }
        if let limit = body["limit"] { q["limit"] = "\(limit)" }
        if let offset = body["offset"] { q["offset"] = "\(offset)" }
        return try getJSON(
          path: "\(route)/\(enc(model))/search",
          headers: [
            "x-space-id": spaceId,
            "x-user-id": callerId,
            "x-user-name": headerName,
          ],
          query: q
        )
      case "read":
        let spaceId = String(body["spaceId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let model = String(body["model"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let id = String(body["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        try assertSafeId(spaceId, label: "空间")
        try assertSafeId(model, label: "模型")
        try assertSafeId(id, label: "记录")
        return try getJSON(
          path: "\(route)/\(enc(model))/records/\(enc(id))",
          headers: [
            "x-space-id": spaceId,
            "x-user-id": callerId,
            "x-user-name": headerName,
          ]
        )
      case "create":
        let spaceId = String(body["spaceId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let model = String(body["model"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        try assertSafeId(spaceId, label: "空间")
        try assertSafeId(model, label: "模型")
        let values = body["values"] as? [String: Any] ?? [:]
        return try postJSON(
          path: "\(route)/\(enc(model))/records",
          headers: [
            "x-space-id": spaceId,
            "x-user-id": callerId,
            "x-user-name": headerName,
          ],
          body: values
        )
      case "write":
        let spaceId = String(body["spaceId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let model = String(body["model"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let id = String(body["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        try assertSafeId(spaceId, label: "空间")
        try assertSafeId(model, label: "模型")
        try assertSafeId(id, label: "记录")
        let values = body["values"] as? [String: Any] ?? [:]
        return try requestJSON(
          method: "PATCH",
          path: "\(route)/\(enc(model))/records/\(enc(id))" + condition,
          headers: [
            "x-space-id": spaceId,
            "x-user-id": callerId,
            "x-user-name": headerName,
          ],
          body: values
        )
      case "unlink":
        let spaceId = String(body["spaceId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let model = String(body["model"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let id = String(body["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        try assertSafeId(spaceId, label: "空间")
        try assertSafeId(model, label: "模型")
        try assertSafeId(id, label: "记录")
        return try requestJSON(
          method: "DELETE",
          path: "\(route)/\(enc(model))/records/\(enc(id))" + condition,
          headers: [
            "x-space-id": spaceId,
            "x-user-id": callerId,
            "x-user-name": headerName,
          ],
          body: nil
        )
      default:
        return fail(400, "verb_unknown", "未知操作")
      }
    } catch let err as NSError where err.domain == "SessionDataHttp" {
      return fail(err.code, err.userInfo["code"] as? String ?? "bad_id", err.localizedDescription)
    } catch {
      return fail(502, "session_data_unreachable", error.localizedDescription)
    }
  }

  /// Align with TS sessionDataHeaderName — Fetch ByteString / HTTP header safety.
  public static func headerName(_ name: String, fallbackId: String) -> String {
    let id = fallbackId.trimmingCharacters(in: .whitespacesAndNewlines)
    let safeId = id.isEmpty ? "caller" : id
    let n = name.trimmingCharacters(in: .whitespacesAndNewlines)
    if n.isEmpty { return safeId }
    for scalar in n.unicodeScalars {
      if scalar.value > 255 { return safeId }
    }
    return n
  }

  private static func assertSafeId(_ value: String, label: String) throws {
    if value.isEmpty {
      throw NSError(
        domain: "SessionDataHttp",
        code: 400,
        userInfo: [NSLocalizedDescriptionKey: "\(label) 不能为空", "code": "bad_id"]
      )
    }
    if value.contains("/") || value.contains("\\") || value.contains("..") || value.contains("\0") {
      throw NSError(
        domain: "SessionDataHttp",
        code: 400,
        userInfo: [NSLocalizedDescriptionKey: "\(label) 不合法", "code": "bad_id"]
      )
    }
  }

  private static func enc(_ s: String) -> String {
    s.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? s
  }

  private static func fail(_ status: Int, _ code: String, _ error: String) -> [String: Any] {
    [
      "ok": false,
      "status": status,
      "body": ["error": error, "code": code] as [String: Any],
    ]
  }

  private static func wrap(_ status: Int, _ body: [String: Any]) -> [String: Any] {
    [
      "ok": (200 ... 299).contains(status),
      "status": status,
      "body": body,
    ]
  }

  private static func getJSON(
    path: String,
    headers: [String: String],
    query: [String: String] = [:]
  ) throws -> [String: Any] {
    var comps = URLComponents(string: "\(base)\(path)")!
    if !query.isEmpty {
      comps.queryItems = query.map { URLQueryItem(name: $0.key, value: $0.value) }
    }
    return try requestJSON(method: "GET", url: comps.url!, headers: headers, body: nil)
  }

  private static func postJSON(
    path: String,
    headers: [String: String],
    body: [String: Any]
  ) throws -> [String: Any] {
    try requestJSON(method: "POST", path: path, headers: headers, body: body)
  }

  private static func requestJSON(
    method: String,
    path: String,
    headers: [String: String],
    body: [String: Any]?
  ) throws -> [String: Any] {
    guard let url = URL(string: "\(base)\(path)") else {
      return fail(500, "bad_url", "bad url")
    }
    return try requestJSON(method: method, url: url, headers: headers, body: body)
  }

  private static func requestJSON(
    method: String,
    url: URL,
    headers: [String: String],
    body: [String: Any]?
  ) throws -> [String: Any] {
    var req = URLRequest(url: url)
    req.httpMethod = method
    req.timeoutInterval = 15
    req.setValue("application/json", forHTTPHeaderField: "content-type")
    for (k, v) in headers {
      req.setValue(v, forHTTPHeaderField: k)
    }
    if let body {
      req.httpBody = try JSONSerialization.data(withJSONObject: body)
    }
    let sem = DispatchSemaphore(value: 0)
    var status = 502
    var parsed: [String: Any] = [:]
    var transportError: Error?
    URLSession.shared.dataTask(with: req) { data, response, error in
      defer { sem.signal() }
      if let error {
        transportError = error
        return
      }
      status = (response as? HTTPURLResponse)?.statusCode ?? 502
      if let data,
         let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
      {
        parsed = obj
      }
    }.resume()
    _ = sem.wait(timeout: .now() + 16)
    if let transportError { throw transportError }
    return wrap(status, parsed)
  }
}
