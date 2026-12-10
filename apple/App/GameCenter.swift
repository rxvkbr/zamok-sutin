import Foundation
import GameKit
import WebKit
#if os(iOS)
import UIKit
#else
import AppKit
#endif

/// Game Center for the castle. The game sends its whole progress (`type: 'progress'`); this class maps it to achievements
/// and leaderboards through GameCenter.json, the same file apple/tools/gamecenter.swift uses to create them in App Store Connect.
///
/// The rules of the game hold here too: nothing is asked of the player. If they decline the Game Center sign-in, the
/// game simply carries on without it, and the «Досягнення» button in the pause menu stays hidden.
@MainActor
final class GameCenter {
    static let shared = GameCenter()

    struct Manifest: Decodable {
        struct Achievement: Decodable { let id: String; let cards: Int?; let mech: String? }
        struct Leaderboard: Decodable { let id: String; let score: String }
        let achievements: [Achievement]
        let leaderboards: [Leaderboard]
    }

    struct Progress: Equatable { var cards = 0; var trig: Set<String> = []; var sparks = 0 }

    private let manifest: Manifest? = {
        guard let url = Bundle.main.url(forResource: "GameCenter", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { NSLog("sutin-gc: GameCenter.json missing"); return nil }
        do { return try JSONDecoder().decode(Manifest.self, from: data) }
        catch { NSLog("sutin-gc: GameCenter.json unreadable %@", "\(error)"); return nil }
    }()

    weak var webView: WKWebView?
    private var progress: Progress?
    /// Percent already reported per achievement and the best score sent per leaderboard, kept across launches,
    /// so each change reaches Game Center once. Game Center keeps the highest values anyway.
    private var sentPercent: [String: Double] = UserDefaults.standard.dictionary(forKey: "gc.percent") as? [String: Double] ?? [:]
    private var sentScore: [String: Int] = UserDefaults.standard.dictionary(forKey: "gc.score") as? [String: Int] ?? [:]
    private var scoreTimer: Timer?
    private var started = false

    var ready: Bool { GKLocalPlayer.local.isAuthenticated }

    /// Called once the game view exists. Game Center shows its own sign-in sheet if the player is not signed in yet.
    func start(_ webView: WKWebView) {
        self.webView = webView
        guard !started else { tellPage(); return }
        started = true
        GKLocalPlayer.local.authenticateHandler = { [weak self] controller, error in
            Task { @MainActor in
                guard let self else { return }
                if let controller { self.present(controller); return }
                if let error { NSLog("sutin-gc: sign-in %@", "\(error)") }
                self.tellPage()
                if self.ready { self.flush() }
            }
        }
    }

    /// Shows or hides «Досягнення» in the pause menu. Also called after each page load.
    func tellPage() {
        webView?.evaluateJavaScript("window.sutinGameCenter&&window.sutinGameCenter(\(ready));0")
    }

    func update(_ body: [String: Any]) {
        progress = Progress(cards: body["cards"] as? Int ?? 0,
                            trig: Set(body["trig"] as? [String] ?? []),
                            sparks: body["sparks"] as? Int ?? 0)
        if ready { flush() }
    }

    /// The pause menu button: open the Game Center dashboard on the achievements.
    func showDashboard() {
        guard ready else { tellPage(); return }
        GKAccessPoint.shared.trigger(state: .achievements) {}
    }

    private func flush() {
        guard let manifest, let p = progress else { return }
        var changed: [GKAchievement] = []
        for a in manifest.achievements {
            let percent: Double
            if let need = a.cards { percent = min(100, Double(p.cards) / Double(max(need, 1)) * 100) }
            else if let mech = a.mech { percent = p.trig.contains(mech) ? 100 : 0 }
            else { continue }
            guard percent > (sentPercent[a.id] ?? 0) else { continue }
            let g = GKAchievement(identifier: a.id)
            g.percentComplete = percent
            g.showsCompletionBanner = true
            changed.append(g)
        }
        if !changed.isEmpty {
            GKAchievement.report(changed) { [weak self] error in
                Task { @MainActor in
                    guard let self else { return }
                    if let error { NSLog("sutin-gc: achievements %@", "\(error)"); return }
                    for g in changed { self.sentPercent[g.identifier] = max(self.sentPercent[g.identifier] ?? 0, g.percentComplete) }
                    UserDefaults.standard.set(self.sentPercent, forKey: "gc.percent")
                }
            }
        }
        // Sparks tick up one by one; send the scores once the counting settles.
        scoreTimer?.invalidate()
        scoreTimer = Timer.scheduledTimer(withTimeInterval: 3, repeats: false) { [weak self] _ in
            Task { @MainActor in self?.sendScores() }
        }
    }

    private func sendScores() {
        guard let manifest, let p = progress, ready else { return }
        for board in manifest.leaderboards {
            let value: Int
            switch board.score {
            case "cards": value = p.cards
            case "sparks": value = p.sparks
            default: continue
            }
            guard value > 0, value > (sentScore[board.id] ?? 0) else { continue }
            GKLeaderboard.submitScore(value, context: 0, player: GKLocalPlayer.local, leaderboardIDs: [board.id]) { [weak self] error in
                Task { @MainActor in
                    guard let self else { return }
                    if let error { NSLog("sutin-gc: leaderboard %@ %@", board.id, "\(error)"); return }
                    self.sentScore[board.id] = max(self.sentScore[board.id] ?? 0, value)
                    UserDefaults.standard.set(self.sentScore, forKey: "gc.score")
                }
            }
        }
    }

    #if os(iOS)
    private func present(_ controller: UIViewController) {
        let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first
        var top = scene?.keyWindow?.rootViewController
        while let next = top?.presentedViewController { top = next }
        top?.present(controller, animated: true)
    }
    #else
    private func present(_ controller: NSViewController) {
        guard let window = NSApp.keyWindow ?? NSApp.windows.first else { return }
        window.contentViewController?.presentAsSheet(controller)
    }
    #endif
}
