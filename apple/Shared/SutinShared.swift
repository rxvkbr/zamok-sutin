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
    /// The game sends "uk", "en" or "zh". Chinese stays a draft until a native speaker has read it.
    private static func pick(_ lang: String, _ uk: String, _ en: String, _ zh: String) -> String {
        switch lang {
        case "en": return en
        case "zh": return zh
        default: return uk
        }
    }
    static func cards(_ lang: String) -> String { pick(lang, "Картки", "Cards", "卡片") }
    static func lastCard(_ lang: String) -> String { pick(lang, "Остання картка", "Latest card", "最新卡片") }
    static func collection(_ lang: String) -> String { pick(lang, "Колекція", "Collection", "收藏") }
    static func noCards(_ lang: String) -> String { pick(lang, "Перша картка чекає в замку", "Your first card waits in the castle", "第一张卡片在城堡里等你") }
    static func allFound(_ lang: String) -> String { pick(lang, "Усі картки вдома", "Every card is home", "所有卡片都到家了") }
    static func castleLit(_ lang: String) -> String { pick(lang, "Замок світиться", "The castle is lit", "城堡亮着灯") }
    static func castleSleeps(_ lang: String) -> String { pick(lang, "Замок дрімає", "The castle dozes", "城堡在打盹") }
    static func found(_ lang: String) -> String { pick(lang, "Знайдено", "Found", "已找到") }
    /// A gentle line that depends on how far the collection has come. Never asks for anything.
    static func cheer(_ s: CardSnapshot) -> String {
        let lang = s.lang
        if s.count == 0 { return noCards(lang) }
        if s.count >= s.total { return allFound(lang) }
        let part = Double(s.count) / Double(max(s.total, 1))
        switch part {
        case ..<0.25: return pick(lang, "Замок знайомиться з тобою", "The castle is getting to know you", "城堡正在认识你")
        case ..<0.5: return pick(lang, "Картки повертаються додому", "The cards are coming home", "卡片正一张张回家")
        case ..<0.75: return pick(lang, "Половина замку вже світиться", "Half the castle glows now", "半座城堡已经亮了")
        default: return pick(lang, "Ще трохи, і всі вдома", "Nearly everyone is home", "再等一等，就都到家了")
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
    /// Optional, so an activity started by an older build still decodes.
    var lang: String? = nil
    var language: String { lang ?? (uk ? "uk" : "en") }
}
#endif
