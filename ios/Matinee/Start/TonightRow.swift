import SwiftUI

struct TonightRow: View {
    var pick: Home.Pick
    @Environment(\.zoom) private var zoom

    var body: some View {
        let route = Route(pick.title, from: "tonight")
        NavigationLink(value: route) {
            HStack(spacing: 14) {
                Poster(card: pick.title, radius: 10).savedBadge(pick.title).frame(width: 74).zoomSource(route, zoom, radius: 10)
                VStack(alignment: .leading, spacing: 3) {
                    Text(pick.title.title).font(.headline)
                    pick.reason.line?.font(.subheadline).foregroundStyle(.muted)
                    if let watch = pick.title.watch, watch.mine {
                        OfferLine(offer: watch).font(.footnote).foregroundStyle(.muted)
                    }
                }
                Spacer(minLength: 0)
            }
            .multilineTextAlignment(.leading)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
    }
}
