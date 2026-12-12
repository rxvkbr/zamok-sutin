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
/// Friends: the cards leaderboard carries each player's found cards in its score context (card n is bit n-1), so the
/// «Друзі» panel can show which cards a friend has without any server of our own.
///
/// The rules of the game hold here too: nothing is asked of the player. If they decline the Game Center sign-in, the
/// game simply carries on without it, and «Друзі» and «Досягнення» stay hidden in the pause menu.
///
/// Walking the castle with friends («Гра разом») lives in Together.swift and uses the same signed-in GKLocalPlayer;
/// `together` in the progress message is the most wizards ever together, for two achievements.
@MainActor
final class GameCenter {
    static let shared = GameCenter()

    struct Manifest: Decodable {
        struct Achievement: Decodable {
            let id: String
            let cards: Int?          // that many cards found (reported as a percentage on the way)
            let mech: String?        // this game mechanism done
            let mechs: [String]?     // all of these done (percentage on the way)
            let count: String?       // a counter from the progress message: sparks, barrels, zones, outfit, together
            let need: Int?           // ...reaching this value
            let all: Bool?           // ...reaching its total (barrelsTotal, zonesTotal)
        }
        struct Leaderboard: Decodable { let id: String; let score: String }
        let achievements: [Achievement]
        let leaderboards: [Leaderboard]
    }

    struct Progress {
        var found: [Int] = []
        var trig: Set<String> = []
        var counts: [String: Int] = [:]
        func count(_ key: String) -> Int { counts[key] ?? 0 }
        /// Found cards as bits for the leaderboard context. Card n is bit n-1; Int holds the first 63.
        var mask: Int { found.reduce(0) { $1 >= 1 && $1 <= 63 ? $0 | (1 << ($1 - 1)) : $0 } }
    }

    private let manifest: Manifest? = {
        guard let url = Bundle.main.url(forResource: "GameCenter", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { NSLog("sutin-gc: GameCenter.json missing"); return nil }
        do { return try JSONDecoder().decode(Manifest.self, from: data) }
        catch { NSLog("sutin-gc: GameCenter.json unreadable %@", "\(error)"); return nil }
    }()

    weak var webView: WKWebView?
    private var progress: Progress?
    /// Percent already reported per achievement and the last score and card mask sent per leaderboard, kept across
    /// launches, so each change reaches Game Center once. Game Center keeps the highest values anyway.
    private var sentPercent: [String: Double] = UserDefaults.standard.dictionary(forKey: "gc.percent") as? [String: Double] ?? [:]
    private var sentScore: [String: Int] = UserDefaults.standard.dictionary(forKey: "gc.score") as? [String: Int] ?? [:]
    private var scoreTimer: Timer?
    private var started = false

    var ready: Bool { GKLocalPlayer.local.isAuthenticated }

    /// Called after each page load. Game Center shows its own sign-in sheet if the player is not signed in yet.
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

    /// Shows or hides «Друзі» and «Досягнення» in the pause menu.
    func tellPage() {
        webView?.evaluateJavaScript("window.sutinGameCenter&&window.sutinGameCenter(\(ready));0")
        Together.shared.start()
    }

    func update(_ body: [String: Any]) {
        var p = Progress()
        p.found = body["found"] as? [Int] ?? []
        p.trig = Set(body["trig"] as? [String] ?? [])
        for key in ["cards", "sparks", "barrels", "barrelsTotal", "zones", "zonesTotal", "outfit", "together"] {
            p.counts[key] = (body[key] as? NSNumber)?.intValue ?? 0
        }
        progress = p
        if ready { flush() }
    }

    /// The pause menu button: open the Game Center dashboard on the achievements.
    func showDashboard() {
        guard ready else { tellPage(); return }
        GKAccessPoint.shared.trigger(state: .achievements) {}
    }

    // MARK: achievements and scores

    private func percent(_ a: Manifest.Achievement, _ p: Progress) -> Double? {
        func part(_ have: Int, _ need: Int) -> Double { need <= 0 ? 0 : min(100, Double(have) / Double(need) * 100) }
        if let need = a.cards { return part(p.count("cards"), need) }
        if let mech = a.mech { return p.trig.contains(mech) ? 100 : 0 }
        if let mechs = a.mechs { return part(mechs.filter(p.trig.contains).count, mechs.count) }
        if let key = a.count {
            if a.all == true { return part(p.count(key), p.count(key + "Total")) }
            if let need = a.need { return part(p.count(key), need) }
        }
        return nil
    }

    private func flush() {
        guard let manifest, let p = progress else { return }
        var changed: [GKAchievement] = []
        for a in manifest.achievements {
            guard let percent = percent(a, p), percent > (sentPercent[a.id] ?? 0) else { continue }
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
            let value = p.count(board.score)
            let context = board.score == "cards" ? p.mask : 0
            guard value > 0, value > (sentScore[board.id] ?? 0) else { continue }
            GKLeaderboard.submitScore(value, context: context, player: GKLocalPlayer.local, leaderboardIDs: [board.id]) { [weak self] error in
                Task { @MainActor in
                    guard let self else { return }
                    if let error { NSLog("sutin-gc: leaderboard %@ %@", board.id, "\(error)"); return }
                    self.sentScore[board.id] = max(self.sentScore[board.id] ?? 0, value)
                    UserDefaults.standard.set(self.sentScore, forKey: "gc.score")
                }
            }
        }
    }

    // MARK: friends

    /// The «Друзі» panel asked for the list: friends who play, with their card counts and found cards.
    func loadFriends() {
        guard ready, let board = manifest?.leaderboards.first(where: { $0.score == "cards" }) else { sendFriends("error", []); return }
        Task { @MainActor in
            // Friends' scores need the friends-list permission; asking happens here, right after the player opened the panel.
            if (try? await GKLocalPlayer.local.loadFriendsAuthorizationStatus()) == .notDetermined {
                _ = try? await GKLocalPlayer.local.loadFriends()
            }
            if (try? await GKLocalPlayer.local.loadFriendsAuthorizationStatus()) == .denied { sendFriends("denied", []); return }
            do {
                guard let lb = try await GKLeaderboard.loadLeaderboards(IDs: [board.id]).first else { sendFriends("error", []); return }
                let (me, entries, _) = try await lb.loadEntries(for: .friendsOnly, timeScope: .allTime, range: NSRange(location: 1, length: 100))
                var list: [[String: Any]] = entries.map { e in
                    ["name": e.player.displayName, "cards": e.score, "mask": e.context, "me": e.player.gamePlayerID == GKLocalPlayer.local.gamePlayerID]
                }
                if let me, !list.contains(where: { $0["me"] as? Bool == true }) {
                    list.append(["name": me.player.displayName, "cards": me.score, "mask": me.context, "me": true])
                }
                sendFriends("ok", list)
            } catch {
                NSLog("sutin-gc: friends %@", "\(error)")
                sendFriends("error", [])
            }
        }
    }

    private func sendFriends(_ state: String, _ list: [[String: Any]]) {
        let payload: [String: Any] = ["state": state, "list": list]
        guard let data = try? JSONSerialization.data(withJSONObject: payload), let json = String(data: data, encoding: .utf8) else { return }
        webView?.evaluateJavaScript("window.sutinFriends&&window.sutinFriends(\(json));0")
    }

    /// «Покликати друга»: Game Center's own sheet for sending a friend request (Messages, Mail, or a friend code).
    func addFriend() {
        guard ready else { tellPage(); return }
        #if os(iOS)
        guard let top = topController() else { return }
        try? GKLocalPlayer.local.presentFriendRequestCreator(from: top)
        #else
        guard let window = NSApp.keyWindow ?? NSApp.windows.first else { return }
        try? GKLocalPlayer.local.presentFriendRequestCreator(from: window)
        #endif
    }

    // MARK: presenting Game Center's own screens

    #if os(iOS)
    private func topController() -> UIViewController? {
        let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first
        var top = scene?.keyWindow?.rootViewController
        while let next = top?.presentedViewController { top = next }
        return top
    }
    private func present(_ controller: UIViewController) {
        topController()?.present(controller, animated: true)
    }
    #else
    private func present(_ controller: NSViewController) {
        guard let window = NSApp.keyWindow ?? NSApp.windows.first else { return }
        window.contentViewController?.presentAsSheet(controller)
    }
    #endif
}
