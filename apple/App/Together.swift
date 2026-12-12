import Foundation
import GameKit
import WebKit
#if os(iOS)
import UIKit
#else
import AppKit
#endif

/// «Гра разом» through Game Center. The page runs the whole game; this class only brings friends together and carries strings.
///
/// - «Покликати друга з Game Center» in the pause menu (`type: 'netGC'`) opens Game Center's own invite sheet, invite-only:
///   there is no matchmaking with strangers. Whoever sends the invitation is the host; the others appear next to them.
/// - A friend who accepts the invitation (GKInviteEventListener) gets the same sheet, which joins them to the match.
/// - When the match is ready the page gets `window.sutinNet.open({host})`. Each string the page sends (`type: 'net'`) goes to
///   all players, positions unreliably and everything else reliably; what arrives goes to `window.sutinNet.recv(string, name)`,
///   where name is the sender's Game Center name, so friends see each other by the names they know.
/// - «Завершити гру разом» sends `netEnd` and the match is disconnected; when everyone else has left, the page hears `end()`.
/// - Screen Time's limit on multiplayer games hides the button (`window.sutinNetGC(false)`), and the invitation is Game Center's
///   own, so parents' settings apply as they do in any game.
@MainActor
final class Together: NSObject {
    static let shared = Together()

    private var current: GKMatch?
    private var hosting = false
    private var listening = false
    private weak var sheet: GKMatchmakerViewController?

    private var available: Bool { GKLocalPlayer.local.isAuthenticated && !GKLocalPlayer.local.isMultiplayerGamingRestricted }

    /// After each page load and Game Center sign-in: listen for invitations, and tell the page whether to show the invite button.
    func start() {
        if GKLocalPlayer.local.isAuthenticated && !listening {
            listening = true
            GKLocalPlayer.local.register(self)
        }
        js("window.sutinNetGC&&window.sutinNetGC(\(available))")
    }

    /// The pause menu button: pick friends in Game Center's sheet.
    func invite(_ recipients: [GKPlayer]? = nil) {
        guard available else { start(); return }
        let request = GKMatchRequest()
        request.minPlayers = 2
        request.maxPlayers = 4
        if let recipients { request.recipients = recipients }
        guard let controller = GKMatchmakerViewController(matchRequest: request) else { return }
        controller.matchmakingMode = .inviteOnly
        open(controller, hosting: true)
    }

    /// A string from the page for everyone in the match.
    func send(_ body: [String: Any]) {
        guard let current, let text = body["d"] as? String, text.count <= 2000, let data = text.data(using: .utf8) else { return }
        let mode: GKMatch.SendDataMode = (body["r"] as? NSNumber)?.boolValue == true ? .reliable : .unreliable
        do { try current.sendData(toAllPlayers: data, with: mode) }
        catch { NSLog("sutin-together: send %@", "\(error)") }
    }

    /// The page ended the game together.
    func end() {
        current?.delegate = nil
        current?.disconnect()
        current = nil
        hosting = false
    }

    // MARK: the sheet

    private func open(_ controller: GKMatchmakerViewController, hosting: Bool) {
        if current != nil { endFromHere() }
        if let sheet { close(sheet) }
        controller.matchmakerDelegate = self
        self.hosting = hosting
        sheet = controller
        #if os(iOS)
        let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first
        var top = scene?.keyWindow?.rootViewController
        while let next = top?.presentedViewController { top = next }
        top?.present(controller, animated: true)
        #else
        (NSApp.keyWindow ?? NSApp.windows.first)?.contentViewController?.presentAsSheet(controller)
        #endif
    }

    private func close(_ controller: GKMatchmakerViewController) {
        #if os(iOS)
        controller.dismiss(animated: true)
        #else
        controller.dismiss(nil)
        #endif
    }

    private func begin(_ found: GKMatch) {
        current = found
        found.delegate = self
        js("window.sutinNet&&window.sutinNet.open({host:\(hosting)})")
    }

    /// The match ended on this side (everyone left, or it failed): tell the page.
    private func endFromHere() {
        end()
        js("window.sutinNet&&window.sutinNet.end()")
    }

    private func deliver(_ data: Data, from player: GKPlayer) {
        guard data.count <= 4000, let text = String(data: data, encoding: .utf8),
              let json = try? JSONSerialization.data(withJSONObject: [text, player.displayName]),
              let args = String(data: json, encoding: .utf8) else { return }
        js("(function(a){window.sutinNet&&window.sutinNet.recv(a[0],a[1])})(\(args))")
    }

    private func js(_ script: String) {
        GameCenter.shared.webView?.evaluateJavaScript(script + ";0")
    }
}

extension Together: GKMatchmakerViewControllerDelegate {
    nonisolated func matchmakerViewControllerWasCancelled(_ viewController: GKMatchmakerViewController) {
        Task { @MainActor in self.close(viewController); self.hosting = false }
    }

    nonisolated func matchmakerViewController(_ viewController: GKMatchmakerViewController, didFailWithError error: Error) {
        NSLog("sutin-together: matchmaking %@", "\(error)")
        Task { @MainActor in self.close(viewController); self.hosting = false }
    }

    nonisolated func matchmakerViewController(_ viewController: GKMatchmakerViewController, didFind match: GKMatch) {
        Task { @MainActor in self.close(viewController); self.begin(match) }
    }
}

extension Together: GKMatchDelegate {
    nonisolated func match(_ match: GKMatch, didReceive data: Data, fromRemotePlayer player: GKPlayer) {
        Task { @MainActor in if match === self.current { self.deliver(data, from: player) } }
    }

    nonisolated func match(_ match: GKMatch, player: GKPlayer, didChange state: GKPlayerConnectionState) {
        Task { @MainActor in
            guard match === self.current, state == .disconnected, match.players.isEmpty else { return }
            self.endFromHere()
        }
    }

    nonisolated func match(_ match: GKMatch, didFailWithError error: Error?) {
        NSLog("sutin-together: match %@", "\(String(describing: error))")
        Task { @MainActor in if match === self.current { self.endFromHere() } }
    }
}

extension Together: GKLocalPlayerListener {
    /// A friend's invitation, accepted in a notification or in Game Center: join their castle.
    nonisolated func player(_ player: GKPlayer, didAccept invite: GKInvite) {
        Task { @MainActor in
            guard let controller = GKMatchmakerViewController(invite: invite) else { return }
            self.open(controller, hosting: false)
        }
    }

    /// The player chose «play with friends» for this game in Game Center: invite them from here, as host.
    nonisolated func player(_ player: GKPlayer, didRequestMatchWithRecipients recipientPlayers: [GKPlayer]) {
        Task { @MainActor in self.invite(recipientPlayers) }
    }
}
