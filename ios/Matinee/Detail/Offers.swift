import SwiftUI

extension Offer {
    /// Only our own wording is translated, never the name of a service.
    var name: Text { type == .search ? Text(LocalizedStringKey(label)) : Text(label) }

    /// What a tap on it does, honest about paying.
    var action: Text {
        switch type {
        case .search: name
        case .rent: Text("Rent at \(label)")
        case .buy: Text("Buy at \(label)")
        case .free: Text("Watch for free on \(label)")
        case .library, .stream, .unknown: mine ? Text("Watch on \(label)") : Text(label)
        }
    }

    /// The small print under it.
    var terms: Text? {
        switch type {
        case .library: Text("In your library")
        case .stream: mine ? Text("In your subscription") : Text("You don't subscribe to it")
        case .free: Text("Free, usually with ads")
        case .rent: Text("Costs extra, for a few days")
        case .buy: Text("Costs extra, to keep")
        case .search: Text("Not found anywhere else")
        case .unknown: nil
        }
    }
}

/// The service with its logo, for lists.
struct OfferLine: View {
    var offer: Offer

    var body: some View {
        HStack(spacing: 6) {
            Logo(path: offer.logo, size: 18)
            offer.name.lineLimit(1)
        }
    }
}

/// The offers below the main button. A search is always among them, last: it still helps when a service has the title.
nonisolated func foldedOffers(_ offers: [Offer], all: Bool) -> (shown: [Offer], folded: Int) {
    let others = offers.dropFirst()
    let found = others.filter { $0.type != .search }, searches = others.filter { $0.type == .search }
    let shown = all ? found : Array(found.prefix(2))
    return (shown + searches, found.count - shown.count)
}

struct OffersSection: View {
    var offers: [Offer]
    @Environment(\.palette) private var palette
    @Environment(\.openURL) private var openURL
    @State private var all = false

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle("Where to watch")
            if let best = offers.first {
                VStack(alignment: .leading, spacing: 8) {
                    if let url = best.url.flatMap(URL.init(string:)) {
                        Button { openURL(url) } label: {
                            HStack(spacing: 12) {
                                if best.logo == nil { Image(systemName: best.type == .search ? "magnifyingglass" : "play.fill") }
                                Logo(path: best.logo, size: 28)
                                best.action.font(.headline).multilineTextAlignment(.leading)
                                Spacer(minLength: 0)
                                Image(systemName: "arrow.up.forward").imageScale(.small)
                            }
                            .foregroundStyle(palette.onAccent.color).padding(.vertical, 4)
                        }
                        .buttonStyle(.glassProminent).controlSize(.large)
                        if best.type != .search || offers.count == 1 {
                            best.terms?.font(.footnote).foregroundStyle(.muted).padding(.horizontal, 4)
                        }
                    } else {
                        OfferRow(offer: best).padding(.horizontal, 16).cardBackground(palette)
                    }
                }
                let others = foldedOffers(offers, all: all)
                if !others.shown.isEmpty {
                    VStack(spacing: 0) {
                        ForEach(others.shown, id: \.self) { offer in
                            if offer != others.shown.first { Divider().overlay(palette.line.color) }
                            OfferRow(offer: offer)
                        }
                        if others.folded > 0 {
                            Divider().overlay(palette.line.color)
                            Button { withAnimation { all = true } } label: {
                                Text("\(others.folded) more").font(.subheadline.weight(.semibold))
                                    .frame(maxWidth: .infinity, minHeight: 46).contentShape(.rect)
                            }
                            .buttonStyle(.plain).foregroundStyle(.tint)
                        }
                    }
                    .padding(.horizontal, 16).cardBackground(palette)
                }
            } else {
                Text("Nobody offers it right now.").foregroundStyle(.muted)
            }
        }
    }
}

private struct OfferRow: View {
    var offer: Offer
    @Environment(\.openURL) private var openURL

    var body: some View {
        if let url = offer.url.flatMap(URL.init(string:)) {
            Button { openURL(url) } label: { row(opens: true) }.buttonStyle(.plain).accessibilityAddTraits(.isLink)
        } else {
            row(opens: false)
        }
    }

    private func row(opens: Bool) -> some View {
        HStack(spacing: 12) {
            if offer.logo == nil {
                Image(systemName: offer.type == .search ? "magnifyingglass" : "play.rectangle").frame(width: 30)
            }
            Logo(path: offer.logo)
            VStack(alignment: .leading, spacing: 1) {
                offer.action.font(.subheadline.weight(.semibold))
                if offer.type != .search { offer.terms?.font(.footnote).foregroundStyle(.muted) }
            }
            Spacer(minLength: 0)
            if opens { Image(systemName: "arrow.up.forward").imageScale(.small).foregroundStyle(.muted) }
        }
        .padding(.vertical, 10).frame(minHeight: 48).contentShape(.rect)
        .accessibilityElement(children: .combine)
    }
}
