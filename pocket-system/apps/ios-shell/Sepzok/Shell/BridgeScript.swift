import Foundation

enum BridgeScript {
    static let assetDomain = "appassets.sepzok.runtime"
    static let scheme = "sepzok"
    static let legacySchemes = ["sepzod"]

    static var documentStart: String {
        """
        \(ChannelBoot.bootInjection())
        document.documentElement.classList.add('ios-shell');
        window.SepzokIos = {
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
          gatewayTransport: function() { return 'ios-bridge'; },
          fusionAuthAvailable: function(hostToken) {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/fusionAuthAvailable', false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.send(JSON.stringify({ hostToken: hostToken || '' }));
            return (xhr.responseText || '').replace(/^\\s+|\\s+$/g, '');
          },
          fusionAuthStart: function(hostToken, schemeCode, authToken, apiBase, deviceId, inviteCode) {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/fusionAuthStart', false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.send(JSON.stringify({
              hostToken: hostToken || '',
              schemeCode: schemeCode || '',
              authToken: authToken || '',
              apiBase: apiBase || '',
              deviceId: deviceId || '',
              inviteCode: inviteCode || ''
            }));
            return (xhr.responseText || '').replace(/^\\s+|\\s+$/g, '');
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
          storePurchaseAvailable: function(hostToken) {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/storePurchaseAvailable', false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.send(JSON.stringify({ hostToken: hostToken || '' }));
            return (xhr.responseText || '').replace(/^\\s+|\\s+$/g, '');
          },
          storePurchaseProducts: function(hostToken, productIds, catalogRequest) {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/storePurchaseProducts', false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.send(JSON.stringify({ hostToken: hostToken || '', productIds: productIds || [], catalogRequest: catalogRequest }));
            return (xhr.responseText || '').replace(/^\\s+|\\s+$/g, '');
          },
          storePurchaseStart: function(hostToken, productId, appAccountToken) {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/storePurchaseStart', false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.send(JSON.stringify({
              hostToken: hostToken || '',
              productId: productId || '',
              appAccountToken: appAccountToken || ''
            }));
            return (xhr.responseText || '').replace(/^\\s+|\\s+$/g, '');
          },
          storePurchaseRestore: function(hostToken, restoreRequest) {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/storePurchaseRestore', false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.send(JSON.stringify({ hostToken: hostToken || '', restoreRequest: restoreRequest }));
            return (xhr.responseText || '').trim();
          },
          storePurchasePending: function(hostToken) {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/storePurchasePending', false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.send(JSON.stringify({ hostToken: hostToken || '' }));
            return xhr.responseText || '{"ok":false,"pending":[]}';
          },
          storePurchaseFinish: function(hostToken, transactionId) {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/storePurchaseFinish', false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.send(JSON.stringify({ hostToken: hostToken || '', transactionId: transactionId || '' }));
            return (xhr.responseText || '').replace(/^\\s+|\\s+$/g, '');
          },
          shareOutbound: function(hostToken, json) {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/shareOutbound', false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.send(JSON.stringify({ hostToken: hostToken || '', payload: json || '{}' }));
            return xhr.responseText || '{"ok":false}';
          },
          savePublicFileRpc: function(hostToken, method, bodyJson) {
            return this.__tokenRpc('savePublicFileRpc', hostToken, method, bodyJson);
          },
          saveUserFileRpc: function(hostToken, method, bodyJson) {
            return this.__tokenRpc('saveUserFileRpc', hostToken, method, bodyJson);
          },
          consumeSharePayload: function(hostToken) {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/consumeSharePayload', false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.send(JSON.stringify({ hostToken: hostToken || '' }));
            return xhr.responseText || '';
          },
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
          systemUiRpc: function(hostToken, method, bodyJson) {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/systemUiRpc', false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.send(JSON.stringify({
              hostToken: hostToken || '',
              method: method || '',
              bodyJson: bodyJson || '{}'
            }));
            return xhr.responseText || '{"ok":false,"status":500,"body":{"error":"empty"}}';
          },
          lanRpc: function(hostToken, method, bodyJson) {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/lanRpc', false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.send(JSON.stringify({
              hostToken: hostToken || '',
              method: method || '',
              bodyJson: bodyJson || '{}'
            }));
            return xhr.responseText || '{"ok":false,"status":500,"body":{"error":"empty"}}';
          },
          packageTransferRpc: function(hostToken, method, bodyJson) {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/packageTransferRpc', false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.send(JSON.stringify({
              hostToken: hostToken || '',
              method: method || '',
              bodyJson: bodyJson || '{}'
            }));
            return xhr.responseText || '{"ok":false,"status":500,"body":{"error":"empty"}}';
          },
          alertRpc: function(hostToken, method, bodyJson) {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/alertRpc', false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.send(JSON.stringify({
              hostToken: hostToken || '',
              method: method || '',
              bodyJson: bodyJson || '{}'
            }));
            return xhr.responseText || '{"ok":false,"status":500,"body":{"error":"empty"}}';
          },
          orientationRpc: function(hostToken, method, bodyJson) {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/orientationRpc', false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.send(JSON.stringify({
              hostToken: hostToken || '',
              method: method || '',
              bodyJson: bodyJson || '{}'
            }));
            return xhr.responseText || '{"ok":false,"status":500,"body":{"error":"empty"}}';
          },
          rewardedAdRpc: function(hostToken, method, bodyJson) {
            return this.__tokenRpc('rewardedAdRpc', hostToken, method, bodyJson);
          },
          rewardedAdConfigured: function(hostToken) {
            try {
              var r = JSON.parse(this.rewardedAdRpc(hostToken, 'configured', '{}'));
              return r && r.ok && r.body && r.body.configured ? '1' : '0';
            } catch (e) { return '0'; }
          },
          rewardedAdProvider: function(hostToken) {
            try {
              var r = JSON.parse(this.rewardedAdRpc(hostToken, 'provider', '{}'));
              return r && r.ok && r.body && r.body.provider ? String(r.body.provider) : '';
            } catch (e) { return ''; }
          },
          showRewardedAd: function(hostToken, ticket, userId) {
            try {
              var r = JSON.parse(this.rewardedAdRpc(hostToken, 'show', JSON.stringify({ ticket: ticket || '', userId: userId || '' })));
              return JSON.stringify({ ok: !!(r && r.ok) });
            } catch (e) { return JSON.stringify({ ok: false }); }
          },
          localeRpc: function(hostToken, method, bodyJson) {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/localeRpc', false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.send(JSON.stringify({
              hostToken: hostToken || '',
              method: method || '',
              bodyJson: bodyJson || '{}'
            }));
            return xhr.responseText || '{"ok":false,"status":500,"body":{"error":"empty"}}';
          },
          canPinShortcut: function() {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/canPinShortcut', false);
            xhr.send('{}');
            try {
              var r = JSON.parse(xhr.responseText || '{}');
              return !!r.ok && !!r.body && !!r.body.canPin;
            } catch (e) { return false; }
          },
          isShortcutPinned: function(hostToken, appId) {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/isShortcutPinned', false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.send(JSON.stringify({ hostToken: hostToken || '', appId: appId || '' }));
            try {
              var r = JSON.parse(xhr.responseText || '{}');
              return !!r.ok && !!r.body && !!r.body.pinned;
            } catch (e) { return false; }
          },
          pinShortcut: function(hostToken, appId, label, iconBase64) {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/pinShortcut', false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.send(JSON.stringify({
              hostToken: hostToken || '',
              appId: appId || '',
              label: label || '',
              iconBase64: iconBase64 || ''
            }));
            return xhr.responseText || '{"ok":false}';
          },
          captureVisible: function(hostToken) {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/captureVisible', false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.send(JSON.stringify({ hostToken: hostToken || '' }));
            return xhr.responseText || '{"ok":false}';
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
          openAppSettings: function(hostToken) {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/openAppSettings', false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.send(JSON.stringify({ hostToken: hostToken || '' }));
            return xhr.responseText || '{"ok":false,"status":500,"body":{"error":"empty"}}';
          },
          openExternalUrl: function(hostToken, url) {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/openExternalUrl', false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.send(JSON.stringify({ hostToken: hostToken || '', url: url || '' }));
            return xhr.responseText || '{"ok":false,"status":500,"body":{"error":"empty"}}';
          },
          emuDevSessionRpc: function(hostToken, method, bodyJson) {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/emuDevSessionRpc', false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.send(JSON.stringify({
              hostToken: hostToken || '',
              method: method || '',
              bodyJson: bodyJson || '{}'
            }));
            return xhr.responseText || '{"ok":false,"status":500,"body":{"error":"empty"}}';
          },
          dataStoreRpc: function(hostToken, method, bodyJson) {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', '\(scheme)://\(assetDomain)/__sepzok/dataStoreRpc', false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.send(JSON.stringify({
              hostToken: hostToken || '',
              method: method || '',
              bodyJson: bodyJson || '{}'
            }));
            return xhr.responseText || '{"ok":false,"status":500,"body":{"error":"empty"}}';
          },
          secureStoreRpc: function(hostToken, method, bodyJson) {
            return this.__tokenRpc('secureStoreRpc', hostToken, method, bodyJson);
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
          // Async: AVAudioEngine must not run under sync XHR (main stuck in WebKit
          // IPC → AudioToolbox RPC timeout → SIGABRT on Simulator).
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
          activityRpc: function(hostToken, method, bodyJson) {
            return this.__tokenRpc('activityRpc', hostToken, method, bodyJson);
          },
          motionRpc: function(hostToken, method, bodyJson) {
            return this.__tokenRpc('motionRpc', hostToken, method, bodyJson);
          },
          imeRpc: function(hostToken, method, bodyJson) {
            return this.__tokenRpc('imeRpc', hostToken, method, bodyJson);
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
          }
        };
        """
    }

    static func safeAreaInjection(
        top: CGFloat,
        right: CGFloat,
        bottom: CGFloat,
        left: CGFloat,
        keyboardBottom: CGFloat,
        keyboardOpen: Bool,
        layoutHeight: CGFloat
    ) -> String {
        let kb = keyboardOpen ? "true" : "false"
        // WKWebView window.innerHeight can sit short of the view bounds (home
        // indicator). Native layout height keeps --vvh / #root filled edge-to-edge.
        return """
        (function(){
          var r = document.documentElement;
          r.classList.add('ios-shell');
          r.style.setProperty('--ios-inset-top', '\(top)px');
          r.style.setProperty('--ios-inset-right', '\(right)px');
          r.style.setProperty('--ios-inset-bottom', '\(bottom)px');
          r.style.setProperty('--ios-inset-left', '\(left)px');
          r.style.setProperty('--safe-top', '\(top)px');
          r.style.setProperty('--safe-right', '\(right)px');
          r.style.setProperty('--safe-bottom', '\(bottom)px');
          r.style.setProperty('--safe-left', '\(left)px');
          r.style.setProperty('--ios-keyboard-bottom', '\(keyboardBottom)px');
          r.style.setProperty('--ios-layout-height', '\(layoutHeight)px');
          // Set --vvh immediately so html/body/wallpaper sizing does not wait
          // on the SPA viewport listener (avoids a white underlay flash/gap).
          r.style.setProperty('--vvh', '\(layoutHeight)px');
          r.style.setProperty('--safe-area-inset-top', 'env(safe-area-inset-top, \(top)px)');
          r.style.setProperty('--safe-area-inset-right', 'env(safe-area-inset-right, \(right)px)');
          r.style.setProperty('--safe-area-inset-bottom', 'env(safe-area-inset-bottom, \(bottom)px)');
          r.style.setProperty('--safe-area-inset-left', 'env(safe-area-inset-left, \(left)px)');
          r.classList.toggle('keyboard-open', \(kb));
          try { window.dispatchEvent(new Event('sepzok-ios-layout')); } catch (e) {}
        })();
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
            try { cur = JSON.parse(localStorage.getItem(key) || localStorage.getItem('zaoget.gateway.v1') || localStorage.getItem('pocket.gateway.v1') || '{}') || {}; } catch (e) { cur = {}; }
            cur.baseUrl = \(baseJson);
            cur.hostSessionSecret = \(secretJson);
            localStorage.setItem(key, JSON.stringify(cur));
            document.documentElement.setAttribute('data-sepzok-native-gateway', '1');
            try { window.dispatchEvent(new Event('sepzok-gateway-changed')); } catch (e2) {}
          } catch (e) {}
        })();
        """
    }

    static func capabilityStreamEvent(_ eventJson: String) -> String {
        customEventInjection(eventName: "sepzap-capability-stream", detailJson: eventJson)
    }

    /// Same probe as Android `MainActivity` system back. Do not use
    /// `webView.goBack()` / `allowsBackForwardNavigationGestures`.
    /// Returns `'1'` (handled), `'exit'` (leave task — iOS no-ops), or `'home'`.
    static let hostBackProbe = """
        (function(){try{var h=window.__sepzokHandleBack;if(typeof h!=='function')return 'home';var r=h();if(r===true||r==='1')return '1';if(r===false||r==='exit')return 'exit';return 'home';}catch(e){return 'home';}})()
        """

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

    /// Quote a string as a JS/JSON string literal.
    /// Do **not** use `JSONSerialization.data(withJSONObject: String)` without
    /// `.fragmentsAllowed` — on modern iOS that throws an ObjC NSException
    /// (not a Swift Error), which `try?` cannot catch and aborts the process
    /// during `webView(_:didFinish:)` session injection.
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
            case "\u{08}": out += "\\b"
            case "\u{0C}": out += "\\f"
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
