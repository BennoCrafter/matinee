import SwiftUI

extension Settings.Scale {
    /// 7 is "3.5" of five stars or "7" of ten.
    func number(_ rating: Int, locale: Locale) -> String {
        switch self {
        case .stars: (Double(rating) / 2).formatted(.number.precision(.fractionLength(0 ... 1)).locale(locale))
        case .ten: rating.formatted(.number.locale(locale))
        }
    }

    func spoken(_ rating: Int?, locale: Locale) -> Text {
        guard let rating else { return Text("Not rated") }
        let number = number(rating, locale: locale)
        return self == .stars ? Text("\(number) of 5 stars") : Text("\(number) of 10")
    }

    /// The rating under a finger at `x` of a control this wide: half stars or whole numbers, never 0.
    static func rating(at x: CGFloat, width: CGFloat) -> Int {
        guard width > 0 else { return 1 }
        return min(max(Int((x / width * 10).rounded(.up)), 1), 10)
    }
}

private func starSymbol(_ star: Int, _ rating: Int) -> String {
    rating >= star * 2 ? "star.fill" : rating == star * 2 - 1 ? "star.leadinghalf.filled" : "star"
}

struct RatingLabel: View {
    var rating: Int
    @Environment(Session.self) private var session
    @Environment(\.locale) private var locale

    var body: some View {
        let scale = session.me?.settings.scale ?? .stars
        Group {
            if scale == .stars {
                HStack(spacing: 1) {
                    ForEach(1 ... 5, id: \.self) { Image(systemName: starSymbol($0, rating)) }
                }
                .imageScale(.small)
            } else {
                Label("\(rating)", systemImage: "star.fill").labelIconToTitleSpacing(3)
            }
        }
        .font(.subheadline.weight(.semibold))
        .foregroundStyle(.tint)
        .accessibilityElement()
        .accessibilityLabel(scale.spoken(rating, locale: locale))
    }
}

/// Tap or drag to rate, the x takes it away again.
struct RatingControl: View {
    @Binding var rating: Int?
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @Environment(\.locale) private var locale
    @State private var width: CGFloat = 0

    var body: some View {
        let scale = session.me?.settings.scale ?? .stars
        HStack(spacing: 8) {
            Group {
                if scale == .stars { stars } else { numbers }
            }
            .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }
            .contentShape(.rect)
            .gesture(SpatialTapGesture().onEnded { set($0.location.x) })
            .simultaneousGesture(DragGesture(minimumDistance: 8).onChanged { drag in
                // Up and down still scrolls the sheet.
                if abs(drag.translation.width) > abs(drag.translation.height) { set(drag.location.x) }
            })
            .accessibilityElement()
            .accessibilityLabel("Rating")
            .accessibilityValue(scale.spoken(rating, locale: locale))
            .accessibilityAdjustableAction { direction in
                switch direction {
                case .increment: rating = min((rating ?? 0) + 1, 10)
                case .decrement: rating = max((rating ?? 1) - 1, 1)
                @unknown default: break
                }
            }

            Button("Remove rating", systemImage: "xmark.circle.fill") { rating = nil }
                .labelStyle(.iconOnly).buttonStyle(.plain).foregroundStyle(.secondary)
                .frame(minWidth: 32, minHeight: 44)
                .opacity(rating == nil ? 0 : 1)
                .disabled(rating == nil)
                .accessibilityHidden(rating == nil)
        }
        .sensoryFeedback(.selection, trigger: rating)
    }

    private var stars: some View {
        HStack(spacing: 0) {
            ForEach(1 ... 5, id: \.self) { star in
                Image(systemName: starSymbol(star, rating ?? 0))
                    .font(.system(size: 34))
                    .foregroundStyle((rating ?? 0) >= star * 2 - 1 ? AnyShapeStyle(.tint) : AnyShapeStyle(.secondary))
                    .frame(maxWidth: .infinity, minHeight: 48)
            }
        }
        .frame(maxWidth: 270)
    }

    private var numbers: some View {
        HStack(spacing: 3) {
            ForEach(1 ... 10, id: \.self) { n in
                let on = n <= (rating ?? 0)
                Text("\(n)")
                    .font(.callout.weight(.bold)).minimumScaleFactor(0.5).lineLimit(1)
                    .foregroundStyle(on ? palette.onAccent.color : palette.muted.color)
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .background(on ? palette.accent.color : palette.line.color.opacity(0.5), in: .rect(cornerRadius: 9))
            }
        }
    }

    private func set(_ x: CGFloat) {
        let new = Settings.Scale.rating(at: x, width: width)
        if new != rating { rating = new }
    }
}
