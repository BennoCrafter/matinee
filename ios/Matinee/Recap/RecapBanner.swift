import SwiftUI

/// Points to the recap: a wall in the icon's colours, with the latest posters standing behind the shelf.
struct RecapBanner: View {
    var year: Int
    var recent: [Entry]
    var action: () -> Void
    @State private var wide = false
    @Environment(\.dynamicTypeSize) private var type

    var body: some View {
        Button(action: action) {
            HStack(spacing: 8) {
                VStack(alignment: .leading, spacing: 8) {
                    Text("Your \(String(year))").font(.system(.largeTitle, design: .rounded, weight: .black)).lineSpacing(-6)
                    Text("Everything you watched, as a story.").font(.subheadline.weight(.semibold))
                }
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
                // Large text needs the room of the posters.
                if !type.isAccessibilitySize { Color.clear.frame(width: wide ? 230 : 162, height: 1) }
            }
            .padding(.leading, 20).padding(.trailing, 22).padding(.vertical, 18)
            .frame(maxWidth: .infinity, minHeight: 150)
            .padding(.bottom, 12)
            .overlay(alignment: .bottomTrailing) {
                if !type.isAccessibilitySize { fan.padding(.trailing, 26).offset(y: 24) }
            }
            .overlay(alignment: .bottom) { Slide.Tone.red.ground.frame(height: 12) }
            .overlay(alignment: .bottomTrailing) {
                Image(systemName: "play.fill").foregroundStyle(Slide.Tone.petrol.text)
                    .frame(width: 44, height: 44).background(Slide.Tone.petrol.ground, in: .circle).padding(.trailing, 14).padding(.bottom, 24)
            }
            .foregroundStyle(Slide.Tone.mustard.text)
            .background(Slide.Tone.mustard.ground)
            .clipShape(.rect(cornerRadius: 22))
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
        .onWide(520) { wide = $0 }
    }

    private var fan: some View {
        HStack(spacing: -36) {
            ForEach(Array(covers.enumerated()), id: \.offset) { i, card in
                Poster(card: card, size: .w500, radius: 9)
                    .overlay { RoundedRectangle(cornerRadius: 9).strokeBorder(Slide.Tone.paper, lineWidth: 3) }
                    .frame(width: 92).rotationEffect(.degrees(Double(i) * 9 - 7))
            }
        }
    }

    private var covers: [Card] {
        var seen = Set<String>()
        return recent.map(\.title).filter { $0.poster != nil && seen.insert($0.id).inserted }.prefix(wide ? 3 : 2).map(\.self)
    }
}
