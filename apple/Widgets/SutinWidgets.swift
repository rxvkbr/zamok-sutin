import SwiftUI
import WidgetKit

@main
struct SutinWidgets: WidgetBundle {
    var body: some Widget {
        LastCardWidget()
        CollectionWidget()
        #if os(iOS)
        CastleLiveActivity()
        #endif
    }
}

// MARK: - Timeline

struct CardEntry: TimelineEntry {
    let date: Date
    let snapshot: CardSnapshot
    let image: CGImage?
}

struct CardProvider: TimelineProvider {
    func placeholder(in context: Context) -> CardEntry { CardEntry(date: .now, snapshot: .placeholder, image: nil) }

    func getSnapshot(in context: Context, completion: @escaping (CardEntry) -> Void) {
        completion(current(preview: context.isPreview))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<CardEntry>) -> Void) {
        // The app reloads the widgets whenever the collection changes, so nothing needs to be scheduled.
        completion(Timeline(entries: [current(preview: false)], policy: .never))
    }

    private func current(preview: Bool) -> CardEntry {
        let snapshot = CardSnapshot.load() ?? (preview ? .placeholder : .empty)
        return CardEntry(date: .now, snapshot: snapshot, image: CardArt.load(Sutin.cardImageURL))
    }
}

extension CardSnapshot {
    static let empty = CardSnapshot(count: 0, total: 0, lang: CardSnapshot.placeholder.lang, found: [], hues: [],
                                    lastNumber: nil, lastName: nil, lastLore: nil, lastHue: nil, updated: .now)
}

enum CardArt {
    static func load(_ url: URL) -> CGImage? {
        guard let src = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
        return CGImageSourceCreateImageAtIndex(src, 0, nil)
    }
}

// MARK: - Look

enum Night {
    static let ink = Color(red: 0.02, green: 0.03, blue: 0.06)
    static let moon = Color(red: 0.93, green: 0.89, blue: 0.80)
    static let ember = Color(red: 0.94, green: 0.65, blue: 0.35)
    static let rune = Color(red: 0.45, green: 0.89, blue: 0.82)
    static func hue(_ h: Double, s: Double = 0.55, b: Double = 0.85) -> Color { Color(hue: h / 360, saturation: s, brightness: b) }

    static func sky(_ hue: Double?) -> some View {
        LinearGradient(colors: [Night.hue(hue ?? 250, s: 0.45, b: 0.22), ink], startPoint: .top, endPoint: .bottom)
    }
}

struct CardImage: View {
    let image: CGImage?
    let hue: Double?
    var body: some View {
        Group {
            if let image {
                Image(decorative: image, scale: 1).resizable().interpolation(.high)
            } else {
                RoundedRectangle(cornerRadius: 8)
                    .fill(Night.hue(hue ?? 36, s: 0.4, b: 0.3))
                    .overlay(Image(systemName: "sparkles").font(.title).foregroundStyle(Night.ember))
            }
        }
        .aspectRatio(256 / 366, contentMode: .fit)
        .clipShape(RoundedRectangle(cornerRadius: 6))
        .shadow(color: Night.hue(hue ?? 36).opacity(0.6), radius: 8)
    }
}

struct CountLabel: View {
    let s: CardSnapshot
    var body: some View {
        HStack(spacing: 4) {
            Image(systemName: "rectangle.portrait.on.rectangle.portrait.fill").font(.caption2)
            Text("\(s.count)").font(.headline.monospacedDigit())
            Text("/ \(s.total)").font(.caption.monospacedDigit()).foregroundStyle(Night.moon.opacity(0.6))
        }
        .foregroundStyle(Night.ember)
    }
}

// MARK: - Latest card

struct LastCardWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "LastCard", provider: CardProvider()) { entry in
            LastCardView(entry: entry)
        }
        .configurationDisplayName("Остання картка · Latest card")
        .description("Картка, яку ти знайшов найостанніше. · The card you found most recently.")
        .supportedFamilies(Self.families)
    }

    static var families: [WidgetFamily] {
        #if os(iOS)
        [.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline]
        #else
        [.systemSmall, .systemMedium]
        #endif
    }
}

struct LastCardView: View {
    let entry: CardEntry
    @Environment(\.widgetFamily) private var family
    private var s: CardSnapshot { entry.snapshot }

    var body: some View {
        content.containerBackground(for: .widget) { Night.sky(s.lastHue) }
    }

    @ViewBuilder private var content: some View {
        switch family {
        #if os(iOS)
        case .accessoryInline:
            if let name = s.lastName { Text("✦ \(name)") } else { Text(Words.noCards(s.lang)) }
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 1) {
                Text("✦ \(Words.lastCard(s.lang))").font(.caption2).widgetAccentable()
                Text(s.lastName ?? Words.noCards(s.lang)).font(.headline).lineLimit(1)
                Text("\(s.count) / \(s.total)").font(.caption.monospacedDigit())
            }
        #endif
        case .systemMedium:
            HStack(spacing: 14) {
                CardImage(image: entry.image, hue: s.lastHue)
                VStack(alignment: .leading, spacing: 6) {
                    Text(Words.lastCard(s.lang).uppercased()).font(.caption2.weight(.semibold)).kerning(1.2)
                        .foregroundStyle(Night.rune)
                    Text(s.lastName ?? Words.noCards(s.lang)).font(.system(.headline, design: .serif))
                        .foregroundStyle(Night.moon).lineLimit(2)
                    if let lore = s.lastLore {
                        Text(lore).font(.caption).foregroundStyle(Night.moon.opacity(0.75)).lineLimit(3)
                    }
                    Spacer(minLength: 0)
                    CountLabel(s: s)
                }
                Spacer(minLength: 0)
            }
        default:
            VStack(spacing: 6) {
                CardImage(image: entry.image, hue: s.lastHue)
                CountLabel(s: s).font(.caption)
            }
        }
    }
}

// MARK: - Collection

struct CollectionWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Collection", provider: CardProvider()) { entry in
            CollectionView(entry: entry)
        }
        .configurationDisplayName("Колекція · Collection")
        .description("Усі картки замку: знайдені світяться. · Every card in the castle: the found ones glow.")
        .supportedFamilies(Self.families)
    }

    static var families: [WidgetFamily] {
        #if os(iOS)
        [.systemSmall, .systemMedium, .systemLarge, .accessoryCircular]
        #else
        [.systemSmall, .systemMedium, .systemLarge]
        #endif
    }
}

struct CollectionView: View {
    let entry: CardEntry
    @Environment(\.widgetFamily) private var family
    private var s: CardSnapshot { entry.snapshot }
    private var part: Double { s.total > 0 ? Double(s.count) / Double(s.total) : 0 }

    var body: some View {
        content.containerBackground(for: .widget) { Night.sky(250) }
    }

    @ViewBuilder private var content: some View {
        switch family {
        #if os(iOS)
        case .accessoryCircular:
            Gauge(value: part) {
                Image(systemName: "sparkles")
            } currentValueLabel: {
                Text("\(s.count)").monospacedDigit()
            }
            .gaugeStyle(.accessoryCircularCapacity)
        #endif
        case .systemSmall:
            VStack(spacing: 8) {
                ZStack {
                    Circle().stroke(Night.moon.opacity(0.12), lineWidth: 9)
                    Circle().trim(from: 0, to: part)
                        .stroke(AngularGradient(colors: [Night.ember, Night.rune, Night.ember], center: .center),
                                style: StrokeStyle(lineWidth: 9, lineCap: .round))
                        .rotationEffect(.degrees(-90))
                        .shadow(color: Night.ember.opacity(0.6), radius: 6)
                    VStack(spacing: 0) {
                        Text("\(s.count)").font(.system(.title, design: .serif).weight(.semibold)).foregroundStyle(Night.moon)
                        Text("/ \(s.total)").font(.caption2).foregroundStyle(Night.moon.opacity(0.6))
                    }
                }
                Text(Words.cheer(s)).font(.caption2).foregroundStyle(Night.moon.opacity(0.8))
                    .multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.8)
            }
        default:
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Text(Words.collection(s.lang).uppercased()).font(.caption2.weight(.semibold)).kerning(1.2)
                        .foregroundStyle(Night.rune)
                    Spacer()
                    CountLabel(s: s)
                }
                Dots(s: s, large: family == .systemLarge)
                if family == .systemLarge {
                    Spacer(minLength: 0)
                    Text(Words.cheer(s)).font(.system(.subheadline, design: .serif)).foregroundStyle(Night.moon)
                }
            }
        }
    }
}

/// One dot per card, in its own colour when found, a faint ring when not yet.
struct Dots: View {
    let s: CardSnapshot
    let large: Bool
    var body: some View {
        let found = Set(s.found)
        // Four rows on the large widget, three on the medium one, however many cards the castle holds.
        let count = large ? max(9, (s.hues.count + 3) / 4) : max(12, (s.hues.count + 2) / 3)
        let columns = Array(repeating: GridItem(.flexible(), spacing: large ? 7 : 5), count: count)
        LazyVGrid(columns: columns, spacing: large ? 9 : 5) {
            ForEach(Array(s.hues.enumerated()), id: \.offset) { i, hue in
                let on = found.contains(i + 1)
                RoundedRectangle(cornerRadius: large ? 4 : 2.5)
                    .fill(on ? Night.hue(hue, s: 0.5, b: 0.9) : Night.moon.opacity(0.06))
                    .overlay(RoundedRectangle(cornerRadius: large ? 4 : 2.5)
                        .stroke(on ? Color.clear : Night.moon.opacity(0.18), lineWidth: 1))
                    .shadow(color: on ? Night.hue(hue).opacity(0.7) : .clear, radius: 3)
                    .aspectRatio(0.72, contentMode: .fit)
            }
        }
    }
}
