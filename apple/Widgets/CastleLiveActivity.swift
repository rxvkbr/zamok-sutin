#if os(iOS)
import ActivityKit
import SwiftUI
import WidgetKit

/// The Dynamic Island while a night in the castle goes on: a little spark in the colour of the latest card and the count.
/// Each new card ticks the count up and sends a soft bloom of light around the spark.
struct CastleLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: CastleAttributes.self) { context in
            LockBanner(context: context)
                .activityBackgroundTint(Night.ink.opacity(0.85))
                .activitySystemActionForegroundColor(Night.moon)
        } dynamicIsland: { context in
            let st = context.state, lang = context.attributes.language
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Thumb(hue: st.hue).padding(.leading, 4)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    VStack(alignment: .trailing, spacing: 0) {
                        Text("\(st.count)")
                            .font(.system(.title, design: .serif).weight(.semibold).monospacedDigit())
                            .foregroundStyle(Night.ember)
                            .contentTransition(.numericText(value: Double(st.count)))
                        Text("/ \(st.total)").font(.caption2.monospacedDigit()).foregroundStyle(.secondary)
                    }
                    .padding(.trailing, 4)
                }
                DynamicIslandExpandedRegion(.center) {
                    VStack(spacing: 2) {
                        Text(context.isStale ? Words.castleSleeps(lang) : Words.castleLit(lang))
                            .font(.caption2.weight(.semibold)).kerning(1).foregroundStyle(Night.rune)
                        Text(st.cardName ?? Words.noCards(lang))
                            .font(.system(.headline, design: .serif)).foregroundStyle(Night.moon).lineLimit(1)
                    }
                }
                DynamicIslandExpandedRegion(.bottom) {
                    Progress(count: st.count, total: st.total, hue: st.hue).padding(.horizontal, 6).padding(.top, 4)
                }
            } compactLeading: {
                Spark(color: st.color, pulse: st.pulse, size: 18, dim: context.isStale)
            } compactTrailing: {
                Text("\(st.count)")
                    .font(.caption.weight(.semibold).monospacedDigit())
                    .foregroundStyle(Night.ember)
                    .contentTransition(.numericText(value: Double(st.count)))
            } minimal: {
                Spark(color: st.color, pulse: st.pulse, size: 16, dim: context.isStale)
            }
            .keylineTint(st.color)
        }
    }
}

extension CastleAttributes.ContentState {
    /// The spell's colour right after a cast, otherwise the colour of the latest card.
    var color: Color {
        if let t = tint {
            return Color(red: Double(t >> 16 & 255) / 255, green: Double(t >> 8 & 255) / 255, blue: Double(t & 255) / 255)
        }
        return Night.hue(hue, s: 0.6, b: 1)
    }
    var pulse: Int { glow + (casts ?? 0) }
}

/// A four-point spark. A new card or a spell makes it hop and glow in that colour.
struct Spark: View {
    let color: Color
    let pulse: Int
    let size: CGFloat
    var dim = false
    var body: some View {
        Image(systemName: "sparkle")
            .font(.system(size: size * 0.8, weight: .bold))
            .foregroundStyle(LinearGradient(colors: [.white, color], startPoint: .top, endPoint: .bottom))
            .shadow(color: color.opacity(dim ? 0.2 : 0.95), radius: dim ? 1 : 6)
            .opacity(dim ? 0.55 : 1)
            .symbolEffect(.bounce, value: pulse)
            .animation(.easeOut(duration: 0.35), value: pulse)
            .frame(width: size, height: size)
    }
}

struct Thumb: View {
    let hue: Double
    var body: some View {
        Group {
            if let img = CardArt.load(Sutin.cardThumbURL) {
                Image(decorative: img, scale: 2).resizable()
            } else {
                RoundedRectangle(cornerRadius: 5).fill(Night.hue(hue, s: 0.4, b: 0.35))
                    .overlay(Image(systemName: "sparkle").foregroundStyle(Night.ember))
            }
        }
        .frame(width: 36, height: 52)
        .clipShape(RoundedRectangle(cornerRadius: 5))
        .shadow(color: Night.hue(hue).opacity(0.7), radius: 6)
    }
}

struct Progress: View {
    let count: Int
    let total: Int
    let hue: Double
    var body: some View {
        GeometryReader { g in
            let w = total > 0 ? g.size.width * CGFloat(count) / CGFloat(total) : 0
            ZStack(alignment: .leading) {
                Capsule().fill(Night.moon.opacity(0.12))
                Capsule().fill(LinearGradient(colors: [Night.ember, Night.hue(hue, s: 0.6, b: 1)], startPoint: .leading, endPoint: .trailing))
                    .frame(width: max(w, 6))
                    .shadow(color: Night.ember.opacity(0.7), radius: 4)
            }
        }
        .frame(height: 6)
    }
}

struct LockBanner: View {
    let context: ActivityViewContext<CastleAttributes>
    var body: some View {
        let st = context.state, lang = context.attributes.language
        HStack(spacing: 14) {
            Thumb(hue: st.hue)
            VStack(alignment: .leading, spacing: 4) {
                Text(context.isStale ? Words.castleSleeps(lang) : Words.castleLit(lang))
                    .font(.caption2.weight(.semibold)).kerning(1).foregroundStyle(Night.rune)
                Text(st.cardName ?? Words.noCards(lang)).font(.system(.headline, design: .serif)).foregroundStyle(Night.moon)
                Progress(count: st.count, total: st.total, hue: st.hue)
            }
            Text("\(st.count)/\(st.total)").font(.subheadline.monospacedDigit()).foregroundStyle(Night.ember)
                .contentTransition(.numericText(value: Double(st.count)))
        }
        .padding(16)
    }
}
#endif
