import Foundation
#if os(iOS)
import ActivityKit
#endif

/// What the app and the widgets share through the App Group container.
enum Sutin {
    static let appGroup = "group.com.rxvkbr.zamoksutin"

    static var container: URL {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup)
            ?? FileManager.default.temporaryDirectory
    }
    static var snapshotURL: URL { container.appendingPathComponent("cards.json") }
    /// The last found card, drawn by the game itself (256 × 366).
    static var cardImageURL: URL { container.appendingPathComponent("card.png") }
    /// A small copy of it for the Live Activity, which only takes small images.
    static var cardThumbURL: URL { container.appendingPathComponent("card-thumb.png") }
}

/// The player's collection as the game last reported it.
struct CardSnapshot: Codable, Equatable {
    var count: Int
    var total: Int
    var lang: String
    var found: [Int]
    var hues: [Double]
    var lastNumber: Int?
    var lastName: String?
    var lastLore: String?
    var lastHue: Double?
    var updated: Date

    var uk: Bool { lang != "en" }

    static func load() -> CardSnapshot? {
        guard let data = try? Data(contentsOf: Sutin.snapshotURL) else { return nil }
        return try? JSONDecoder().decode(CardSnapshot.self, from: data)
    }

    func save() {
        guard let data = try? JSONEncoder().encode(self) else { return }
        try? data.write(to: Sutin.snapshotURL, options: .atomic)
    }

    static let placeholder = CardSnapshot(
        count: 12, total: 36, lang: Locale.current.language.languageCode?.identifier == "uk" ? "uk" : "en",
        found: Array(1...12), hues: (0..<36).map { Double(($0 * 37) % 360) },
        lastNumber: 12, lastName: "Ярема Тихосвіт",
        lastLore: "Носив світло в кишені й позичав його кожному, хто боявся темряви.",
        lastHue: 42, updated: .now)
}

/// Short warm lines for the widgets and the Dynamic Island, in the game's language.
enum Words {
    static func cards(_ uk: Bool) -> String { uk ? "Картки" : "Cards" }
    static func lastCard(_ uk: Bool) -> String { uk ? "Остання картка" : "Latest card" }
    static func collection(_ uk: Bool) -> String { uk ? "Колекція" : "Collection" }
    static func noCards(_ uk: Bool) -> String { uk ? "Перша картка чекає в замку" : "Your first card waits in the castle" }
    static func allFound(_ uk: Bool) -> String { uk ? "Усі картки вдома" : "Every card is home" }
    static func castleLit(_ uk: Bool) -> String { uk ? "Замок світиться" : "The castle is lit" }
    static func castleSleeps(_ uk: Bool) -> String { uk ? "Замок дрімає" : "The castle dozes" }
    static func found(_ uk: Bool) -> String { uk ? "Знайдено" : "Found" }
    /// A gentle line that depends on how far the collection has come. Never asks for anything.
    static func cheer(_ s: CardSnapshot) -> String {
        let uk = s.uk
        if s.count == 0 { return noCards(uk) }
        if s.count >= s.total { return allFound(uk) }
        let part = Double(s.count) / Double(max(s.total, 1))
        switch part {
        case ..<0.25: return uk ? "Замок знайомиться з тобою" : "The castle is getting to know you"
        case ..<0.5: return uk ? "Картки повертаються додому" : "The cards are coming home"
        case ..<0.75: return uk ? "Половина замку вже світиться" : "Half the castle glows now"
        default: return uk ? "Ще трохи, і всі вдома" : "Nearly everyone is home"
        }
    }
}

#if os(iOS)
/// The Live Activity shown in the Dynamic Island while a night in the castle is going on.
struct CastleAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var count: Int
        var total: Int
        var cardName: String?
        var hue: Double
        /// Grows by one with each card found during this session; the island uses it to replay its glow.
        var glow: Int
        /// The colour (0xRRGGBB) of the spell cast last; nil once a new card takes the stage.
        var tint: Int? = nil
        /// Grows with each cast, so the spark hops in the spell's colour.
        var casts: Int? = nil
    }
    var uk: Bool
}
#endif
