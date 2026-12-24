import Kingfisher
import SwiftUI

struct Poster: View {
    var card: Card
    var size = ImageSize.w500
    var radius: CGFloat = 14
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette

    var body: some View {
        Color.clear
            .aspectRatio(2 / 3, contentMode: .fit)
            .overlay {
                if let url = session.image(card.poster, size) {
                    KFImage(url).placeholder { palette.line.color }.fade(duration: 0.2).resizable().scaledToFill()
                } else {
                    ZStack {
                        palette.line.color
                        Text(card.title).font(.caption.bold()).multilineTextAlignment(.center).minimumScaleFactor(0.5).padding(6)
                    }
                }
            }
            .clipShape(.rect(cornerRadius: radius))
            .accessibilityHidden(true)
    }
}

struct Logo: View {
    var path: String?
    var size: CGFloat = 30
    @Environment(Session.self) private var session

    var body: some View {
        if let url = session.image(path, .w185) {
            KFImage(url).resizable().scaledToFit().frame(width: size, height: size).clipShape(.rect(cornerRadius: size / 4))
                .accessibilityHidden(true)
        }
    }
}

/// A title page and the poster it grows out of. The same title can be on one page twice.
struct Route: Hashable {
    var card: Card
    var source: String

    init(_ card: Card, from place: String) {
        self.card = card
        source = place + card.id
    }
}

extension EnvironmentValues {
    @Entry var zoom: Namespace.ID?
}

/// Every tab's stack: title pages open from any poster.
struct TitleStack<Content: View>: View {
    @ViewBuilder var content: Content
    @Namespace private var zoom

    var body: some View {
        NavigationStack {
            content.navigationDestination(for: Route.self) { route in
                TitlePage(card: route.card).navigationTransition(.zoom(sourceID: route.source, in: zoom))
            }
        }
        .environment(\.zoom, zoom)
    }
}

extension View {
    @ViewBuilder func zoomSource(_ route: Route, _ zoom: Namespace.ID?, radius: CGFloat = 14) -> some View {
        if let zoom {
            matchedTransitionSource(id: route.source, in: zoom) { $0.clipShape(.rect(cornerRadius: radius)) }
        } else {
            self
        }
    }
}

struct Photo: View {
    var path: String?
    var name: String
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette

    var body: some View {
        ZStack {
            palette.line.color
            if let url = session.image(path, .w185) {
                Color.clear.overlay(alignment: .top) { KFImage(url).fade(duration: 0.2).resizable().scaledToFill() }
            } else {
                Text(name.split(separator: " ").compactMap(\.first).prefix(2).map(String.init).joined()).font(.title2.bold())
                    .foregroundStyle(.secondary)
            }
        }
        .clipShape(.rect(cornerRadius: 14))
        .accessibilityHidden(true)
    }
}
