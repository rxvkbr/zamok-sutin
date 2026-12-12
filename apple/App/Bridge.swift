import Foundation
import WebKit
import WidgetKit
#if os(iOS)
import UIKit
#else
import AppKit
#endif

/// Receives messages from the game (window.webkit.messageHandlers.sutin) and passes them on
/// to the widgets, the Live Activity, Game Center and «Гра разом» through Game Center (Together).
final class Bridge: NSObject, WKScriptMessageHandler {
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
        switch type {
        case "cards": cards(body)
        case "play":
            #if os(iOS)
            CastleActivity.shared.start(CardSnapshot.load())
            #endif
        case "cast":
            #if os(iOS)
            CastleActivity.shared.cast(color: (body["color"] as? NSNumber)?.intValue ?? 0x8ff0e0)
            #endif
        case "progress": GameCenter.shared.update(body)
        case "gc": GameCenter.shared.showDashboard()
        case "friends": GameCenter.shared.loadFriends()
        case "addFriend": GameCenter.shared.addFriend()
        case "netGC": Together.shared.invite()
        case "net": Together.shared.send(body)
        case "netEnd": Together.shared.end()
        case "log": NSLog("sutin-js: %@", body["m"] as? String ?? "")
        default: break
        }
    }

    private func cards(_ body: [String: Any]) {
        let card = body["card"] as? [String: Any]
        let fresh = body["fresh"] as? Bool ?? false
        let snapshot = CardSnapshot(
            count: body["count"] as? Int ?? 0,
            total: body["total"] as? Int ?? 0,
            lang: body["lang"] as? String ?? "uk",
            found: body["found"] as? [Int] ?? [],
            hues: (body["hues"] as? [NSNumber])?.map(\.doubleValue) ?? [],
            lastNumber: card?["n"] as? Int,
            lastName: card?["name"] as? String,
            lastLore: card?["lore"] as? String,
            lastHue: (card?["hue"] as? NSNumber)?.doubleValue,
            updated: .now)
        let old = CardSnapshot.load()
        snapshot.save()
        if let png = card?["png"] as? String, let data = Self.decode(png),
           old?.lastNumber != snapshot.lastNumber || !FileManager.default.fileExists(atPath: Sutin.cardImageURL.path) {
            try? data.write(to: Sutin.cardImageURL, options: .atomic)
            if let thumb = Self.thumbnail(data) { try? thumb.write(to: Sutin.cardThumbURL, options: .atomic) }
        }
        if old != snapshot.withoutDate(old?.updated) { WidgetCenter.shared.reloadAllTimelines() }
        #if os(iOS)
        CastleActivity.shared.update(snapshot, fresh: fresh)
        #endif
    }

    private static func decode(_ dataURL: String) -> Data? {
        guard let comma = dataURL.firstIndex(of: ",") else { return nil }
        return Data(base64Encoded: String(dataURL[dataURL.index(after: comma)...]))
    }

    /// A 72 × 103 copy of the card for the Dynamic Island.
    private static func thumbnail(_ data: Data) -> Data? {
        let size = CGSize(width: 72, height: 103)
        #if os(iOS)
        guard let image = UIImage(data: data) else { return nil }
        let format = UIGraphicsImageRendererFormat(); format.scale = 2
        return UIGraphicsImageRenderer(size: size, format: format).pngData { _ in
            image.draw(in: CGRect(origin: .zero, size: size))
        }
        #else
        return nil
        #endif
    }
}

private extension CardSnapshot {
    func withoutDate(_ date: Date?) -> CardSnapshot {
        var copy = self; copy.updated = date ?? updated; return copy
    }
}

extension Bridge: WKNavigationDelegate {
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        NSLog("sutin: page loaded")
        GameCenter.shared.start(webView)
        #if os(iOS)
        (webView as? GameWebView)?.resendInsets()
        #endif
        #if DEBUG
        // For checks in the simulator: `simctl launch … -SutinEval "<js>"` runs the script once after the first load.
        if let js = UserDefaults.standard.string(forKey: "SutinEval"), !Self.evaluated {
            Self.evaluated = true
            webView.evaluateJavaScript(js) { _, error in if let error { NSLog("sutin: eval failed %@", "\(error)") } }
        }
        #endif
    }
    #if DEBUG
    private static var evaluated = false
    #endif
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { NSLog("sutin: load failed %@", "\(error)") }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { NSLog("sutin: load failed %@", "\(error)") }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { NSLog("sutin: web process ended, reloading"); webView.reload() }
}
