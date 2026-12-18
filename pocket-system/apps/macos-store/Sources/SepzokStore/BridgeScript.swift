import Foundation

enum BridgeScript {
  static let assetDomain = "appassets.sepzok.desktop"
  static let scheme = "sepzok"

  private static func baked(_ key: String) -> String? {
    guard let raw = Bundle.main.object(forInfoDictionaryKey: key) as? String else {
      return nil
    }
    let value = raw.trimmingCharacters(in: .whitespacesAndNewlines)
    if value.isEmpty || value.hasPrefix("$(") { return nil }
    return value
  }

  private static func shippingValue(envKey: String, plistKey: String) -> String {
    if let env = ProcessInfo.processInfo.environment[envKey], !env.isEmpty {
      return env
    }
    return baked(plistKey) ?? ""
  }

  private static func jsSingle(_ value: String) -> String {
    value.replacingOccurrences(of: "\\", with: "\\\\")
      .replacingOccurrences(of: "'", with: "\\'")
  }

  static var documentStart: String {
    let pageRegion = shippingValue(envKey: "SEPZOK_PAGE_REGION", plistKey: "SepzokPageRegion")
    let channelId = shippingValue(envKey: "SEPZOK_CHANNEL_ID", plistKey: "SepzokChannelId")
    let legalPack = shippingValue(envKey: "SEPZOK_LEGAL_PACK", plistKey: "SepzokLegalPack")
    let capsRaw = shippingValue(envKey: "SEPZOK_CAPABILITIES", plistKey: "SepzokCapabilities")
    let caps = capsRaw.split(whereSeparator: { $0.isWhitespace }).map(String.init).sorted().map { piece in
      "'\(jsSingle(piece))'"
    }.joined(separator: ",")
    let reg = jsSingle(pageRegion)
    let pid = jsSingle(channelId)
    let legal = jsSingle(legalPack)
    return """
    window.__sepzokRegion = '\(reg)';
    window.__sepzokShipping = { profileId: '\(pid)', region: '\(reg)', legalPack: '\(legal)', capabilities: [\(caps)] };
    document.documentElement.classList.add('mac-shell');
    window.SepzokMac = {
      __tokenRpc: function(path, hostToken, method, bodyJson) {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/' + path, false);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.send(JSON.stringify({
          hostToken: hostToken || '',
          method: method || '',
          bodyJson: bodyJson || '{}'
        }));
        return xhr.responseText || '{"ok":false,"status":500,"body":{"error":"empty"}}';
      },
      gatewayRpc: function(hostToken, secret, principal, method, bodyJson) {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/gatewayRpc', false);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.send(JSON.stringify({
          hostToken: hostToken || '',
          secret: secret || '',
          principal: principal || '',
          method: method || '',
          bodyJson: bodyJson || '{}'
        }));
        return xhr.responseText || '{"ok":false,"status":500,"body":{"error":"empty"}}';
      },
      gatewayTransport: function() { return 'mac-bridge'; },
      systemColorScheme: function() {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/systemColorScheme', false);
        xhr.send('{}');
        try {
          var r = JSON.parse(xhr.responseText || '{}');
          var scheme = r && r.body && r.body.colorScheme;
          if (scheme === 'dark' || scheme === 'light') return scheme;
        } catch (e) {}
        return 'light';
      },
      captureVisible: function(hostToken) {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/captureVisible', false);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.send(JSON.stringify({ hostToken: hostToken || '' }));
        return xhr.responseText || '{"ok":false}';
      },
      oauthAppleStart: function(hostToken) {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/oauthAppleStart', false);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.send(JSON.stringify({ hostToken: hostToken || '' }));
        return (xhr.responseText || '').replace(/^\\s+|\\s+$/g, '');
      },
      oauthBrowserStart: function(hostToken, url) {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/oauthBrowserStart', false);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.send(JSON.stringify({ hostToken: hostToken || '', url: url || '' }));
        return (xhr.responseText || '').replace(/^\\s+|\\s+$/g, '');
      },
      memoryInfo: function(hostToken) {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/memoryInfo', false);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.send(JSON.stringify({ hostToken: hostToken || '' }));
        return xhr.responseText || '{}';
      },
      peekLastCrash: function(hostToken) {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/peekLastCrash', false);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.send(JSON.stringify({ hostToken: hostToken || '' }));
        return xhr.responseText || '';
      },
      peekCrashRing: function(hostToken) {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/peekCrashRing', false);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.send(JSON.stringify({ hostToken: hostToken || '' }));
        return xhr.responseText || '[]';
      },
      consumeLastCrash: function(hostToken) {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/consumeLastCrash', false);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.send(JSON.stringify({ hostToken: hostToken || '' }));
        return xhr.responseText || '';
      },
      consumeCrashRing: function(hostToken) {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/consumeCrashRing', false);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.send(JSON.stringify({ hostToken: hostToken || '' }));
        return xhr.responseText || '[]';
      },
      noteJsCrash: function(hostToken, json) {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/noteJsCrash', false);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.send(JSON.stringify({ hostToken: hostToken || '', payload: json || '{}' }));
        return xhr.responseText || '{"ok":true}';
      },
      notifyHostFirstPaint: function(hostToken) {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/notifyHostFirstPaint', false);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.send(JSON.stringify({ hostToken: hostToken || '' }));
        return xhr.responseText || '{"ok":true}';
      },
      exitApp: function(hostToken) {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/exitApp', false);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.send(JSON.stringify({ hostToken: hostToken || '' }));
        return xhr.responseText || '{"ok":true}';
      },
      openAppSettings: function(hostToken) {
        return this.__tokenRpc('openAppSettings', hostToken, 'open', '{}');
      },
      openExternalUrl: function(hostToken, url) {
        return this.__tokenRpc('openExternalUrl', hostToken, 'open', JSON.stringify({ url: url || '' }));
      },
      dataStoreRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('dataStoreRpc', hostToken, method, bodyJson);
      },
      secureStoreRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('secureStoreRpc', hostToken, method, bodyJson);
      },
      emuDevSessionRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('emuDevSessionRpc', hostToken, method, bodyJson);
      },
      savePublicFileRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('savePublicFileRpc', hostToken, method, bodyJson);
      },
      saveUserFileRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('saveUserFileRpc', hostToken, method, bodyJson);
      },
      remindRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('remindRpc', hostToken, method, bodyJson);
      },
      clipboardRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('clipboardRpc', hostToken, method, bodyJson);
      },
      deviceRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('deviceRpc', hostToken, method, bodyJson);
      },
      permissionRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('permissionRpc', hostToken, method, bodyJson);
      },
      speechRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('speechRpc', hostToken, method, bodyJson);
      },
      speechRpcStart: function(hostToken, method, bodyJson, callId) {
        var done = function(raw) {
          var cb = window.__sepzokSpeechRpcDone;
          if (typeof cb === 'function') cb(callId, raw);
        };
        var fail = '{"ok":false,"status":502,"body":{"error":"bridge"}}';
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/speechRpc', true);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.onload = function() { done(xhr.responseText || fail); };
        xhr.onerror = function() { done(fail); };
        xhr.send(JSON.stringify({
          hostToken: hostToken || '',
          method: method || '',
          bodyJson: bodyJson || '{}'
        }));
      },
      hostHttpRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('hostHttpRpc', hostToken, method, bodyJson);
      },
      appLogRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('appLogRpc', hostToken, method, bodyJson);
      },
      networkAuditRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('networkAuditRpc', hostToken, method, bodyJson);
      },
      taskKeepAliveRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('taskKeepAliveRpc', hostToken, method, bodyJson);
      },
      speechInferRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('speechInferRpc', hostToken, method, bodyJson);
      },
      llmRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('llmRpc', hostToken, method, bodyJson);
      },
      imageRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('imageRpc', hostToken, method, bodyJson);
      },
      ocrRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('ocrRpc', hostToken, method, bodyJson);
      },
      videoRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('videoRpc', hostToken, method, bodyJson);
      },
      detectRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('detectRpc', hostToken, method, bodyJson);
      },
      decisionRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('decisionRpc', hostToken, method, bodyJson);
      },
      assetKitRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('assetKitRpc', hostToken, method, bodyJson);
      },
      onDeviceMemoryRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('onDeviceMemoryRpc', hostToken, method, bodyJson);
      },
      onDeviceStorageRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('onDeviceStorageRpc', hostToken, method, bodyJson);
      },
      canPinShortcut: function() { return false; },
      isShortcutPinned: function() { return false; },
      pinShortcut: function() { return '{"ok":false,"status":501,"body":{"error":"mac pin unsupported"}}'; },
      shareOutbound: function(hostToken, json) {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/shareOutbound', false);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.send(JSON.stringify({ hostToken: hostToken || '', payload: json || '{}' }));
        return xhr.responseText || '{"ok":false}';
      },
      consumeSharePayload: function() { return ''; },
      systemUiRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('systemUiRpc', hostToken, method, bodyJson);
      },
      orientationRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('orientationRpc', hostToken, method, bodyJson);
      },
      localeRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('localeRpc', hostToken, method, bodyJson);
      },
      lanRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('lanRpc', hostToken, method, bodyJson);
      },
      packageTransferRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('packageTransferRpc', hostToken, method, bodyJson);
      },
      alertRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('alertRpc', hostToken, method, bodyJson);
      },
      displayLanRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('displayLanRpc', hostToken, method, bodyJson);
      },
      openAppReplicaRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('openAppReplicaRpc', hostToken, method, bodyJson);
      },
      openAppReplicaRpcStart: function(hostToken, method, bodyJson, callId) {
        var done = function(raw) {
          var cb = window.__sepzokReplicaRpcDone;
          if (typeof cb === 'function') cb(callId, raw);
        };
        var fail = '{"ok":false,"status":502,"body":{"error":"bridge"}}';
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/openAppReplicaRpc', true);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.onload = function() { done(xhr.responseText || fail); };
        xhr.onerror = function() { done(fail); };
        xhr.send(JSON.stringify({
          hostToken: hostToken || '',
          method: method || '',
          bodyJson: bodyJson || '{}'
        }));
      },
      cloudCapNodeRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('cloudCapNodeRpc', hostToken, method, bodyJson);
      },
      activityRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('activityRpc', hostToken, method, bodyJson);
      },
      motionRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('motionRpc', hostToken, method, bodyJson);
      },
      imeRpc: function(hostToken, method, bodyJson) {
        return this.__tokenRpc('imeRpc', hostToken, method, bodyJson);
      }
    };
    """
  }

  static func gatewaySessionInjection(hostBridgeToken: String, hostSessionSecret: String, baseUrl: String) -> String {
    let tokenJson = jsonQuote(hostBridgeToken)
    let secretJson = jsonQuote(hostSessionSecret)
    let baseJson = jsonQuote(baseUrl)
    return """
    (function(){
      window.__sepzokHostBridgeToken = \(tokenJson);
      try {
        var key = 'sepzok.gateway.v1';
        var cur = {};
        try { cur = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (e) { cur = {}; }
        cur.baseUrl = \(baseJson);
        cur.hostSessionSecret = \(secretJson);
        localStorage.setItem(key, JSON.stringify(cur));
        document.documentElement.setAttribute('data-sepzok-native-gateway', '1');
        try { window.dispatchEvent(new Event('sepzok-gateway-changed')); } catch (e2) {}
      } catch (e) {}
    })();
    """
  }

  static func customEventInjection(eventName: String, detailJson: String) -> String {
    let quoted = jsonQuote(detailJson)
    let nameQuoted = jsonQuote(eventName)
    return """
    (function(){
      try {
        var name = \(nameQuoted);
        var detail = JSON.parse(\(quoted));
        window.dispatchEvent(new CustomEvent(name, { detail: detail }));
      } catch (e) {}
    })();
    """
  }

  private static func jsonQuote(_ value: String) -> String {
    var out = "\""
    out.reserveCapacity(value.utf16.count + 2)
    for ch in value.unicodeScalars {
      switch ch {
      case "\"": out += "\\\""
      case "\\": out += "\\\\"
      case "\n": out += "\\n"
      case "\r": out += "\\r"
      case "\t": out += "\\t"
      default:
        if ch.value < 0x20 {
          out += String(format: "\\u%04x", ch.value)
        } else {
          out.unicodeScalars.append(ch)
        }
      }
    }
    out += "\""
    return out
  }
}
