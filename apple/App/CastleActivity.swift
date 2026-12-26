#if os(iOS)
import ActivityKit
import SwiftUI

/// The Dynamic Island companion. It starts when a night in the castle starts and only ever shows
/// what the player already has: the count, the latest card and a warm glow when a new one arrives.
/// It never asks the player to come back, and it goes quiet (stale) a little while after they leave.
@MainActor
final class CastleActivity {
    static let shared = CastleActivity()
    private var activity: Activity<CastleAttributes>?
    private var glow = 0
    private var last: CardSnapshot?
    private var tint: Int?
    private var casts = 0
    private var lastPush = Date.distantPast
    private var pending = false

    private init() {
        // Closing the app ends the night: the island lets go at once.
        NotificationCenter.default.addObserver(forName: UIApplication.willTerminateNotification, object: nil, queue: .main) { _ in
            let all = Activity<CastleAttributes>.activities
            let done = DispatchSemaphore(value: 0)
            Task.detached {
                for a in all { await a.end(nil, dismissalPolicy: .immediate) }
                done.signal()
            }
            _ = done.wait(timeout: .now() + 2)
        }
    }

    func start(_ snapshot: CardSnapshot?) {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        if let activity, activity.activityState == .active { return }
        let s = snapshot ?? .placeholder
        let leftovers = Activity<CastleAttributes>.activities
        Task {
            for old in leftovers { await old.end(nil, dismissalPolicy: .immediate) }
        }
        glow = 0; tint = nil; casts = 0; last = s
        activity = try? Activity.request(
            attributes: CastleAttributes(uk: s.lang != "en", lang: s.lang),
            content: ActivityContent(state: state(s), staleDate: .now.addingTimeInterval(4 * 3600)),
            pushType: nil)
    }

    func update(_ snapshot: CardSnapshot, fresh: Bool) {
        guard let activity else { return }
        if fresh { glow += 1; tint = nil }
        last = snapshot
        let content = ActivityContent(state: state(snapshot), staleDate: .now.addingTimeInterval(4 * 3600))
        Task { await activity.update(content) }
    }

    /// A spell was cast: the island takes its colour. Casts come fast, so updates are batched
    /// to at most one every half second (ActivityKit throttles anything faster anyway).
    func cast(color: Int) {
        guard activity != nil else { return }
        tint = color
        casts += 1
        guard !pending else { return }
        pending = true
        let wait = max(0, 0.5 - Date.now.timeIntervalSince(lastPush))
        Task { @MainActor in
            try? await Task.sleep(for: .seconds(wait))
            pending = false
            lastPush = .now
            guard let activity else { return }
            let s = last ?? CardSnapshot.load() ?? .placeholder
            await activity.update(ActivityContent(state: state(s), staleDate: .now.addingTimeInterval(4 * 3600)))
        }
    }

    func sceneChanged(_ phase: ScenePhase) {
        guard let activity else { return }
        switch phase {
        case .background:
            // The player stepped away: the island keeps the glow for a while, then dozes off on its own.
            let content = ActivityContent(state: activity.content.state, staleDate: .now.addingTimeInterval(20 * 60))
            Task { await activity.update(content) }
        case .active:
            let content = ActivityContent(state: activity.content.state, staleDate: .now.addingTimeInterval(4 * 3600))
            Task { await activity.update(content) }
        default: break
        }
    }

    private func state(_ s: CardSnapshot) -> CastleAttributes.ContentState {
        .init(count: s.count, total: s.total, cardName: s.lastName, hue: s.lastHue ?? 36, glow: glow, tint: tint, casts: casts)
    }
}
#endif
