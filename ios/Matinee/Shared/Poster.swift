import Kingfisher
import SwiftUI

struct Poster: View {
    var path: String?
    var title: String
    var size: ImageSize
    var radius: CGFloat
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette

    init(path: String?, title: String, size: ImageSize = .w185, radius: CGFloat) {
        (self.path, self.title, self.size, self.radius) = (path, title, size, radius)
    }

    init(card: Card, size: ImageSize = .w500, radius: CGFloat = 14) {
        self.init(path: card.poster, title: card.title, size: size, radius: radius)
    }

    var body: some View {
        Color.clear
            .aspectRatio(2 / 3, contentMode: .fit)
            .overlay {
                if let url = session.image(path, size) {
                    KFImage(url).placeholder { palette.line.color }.fade(duration: 0.2).resizable().scaledToFill()
                } else {
                    ZStack {
                        palette.line.color
                        Text(title).font(.caption.bold()).multilineTextAlignment(.center).minimumScaleFactor(0.5).padding(6)
                    }
                }
            }
            .clipShape(.rect(cornerRadius: radius))
            .accessibilityHidden(true)
    }
}

extension View {
    /// On a poster: this title is on my watchlist.
    func savedBadge(_ card: Card?) -> some View {
        overlay(alignment: .topTrailing) {
            if card?.listed == true {
                Image(systemName: "bookmark.fill").font(.system(size: 11, weight: .bold)).foregroundStyle(.white)
                    .frame(width: 24, height: 24).background(.black.opacity(0.72), in: .circle).padding(5)
                    .accessibilityLabel("On your watchlist")
            }
        }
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

/// A title page and the poster it grows out of, or the page of a list. The same title can be on one page twice.
struct Route: Hashable {
    var card: Card?
    var list: NamedList?
    /// Nil when there is no poster to grow out of.
    var source: String?

    init(_ card: Card, from place: String) {
        self.card = card
        source = place + card.id
    }

    init(_ card: Card) { self.card = card }
    init(_ list: NamedList) { self.list = list }
}

extension EnvironmentValues {
    @Entry var zoom: Namespace.ID?
}

/// Every tab's stack: title pages open from any poster.
struct TitleStack<Content: View>: View {
    var inChat = false
    @ViewBuilder var content: Content
    @Environment(Session.self) private var session
    @Namespace private var zoom
    @State private var path: [Route] = []
    @State private var isShown = false

    var body: some View {
        NavigationStack(path: $path) {
            content.navigationDestination(for: Route.self) { route in
                if let list = route.list {
                    ListPage(list: list)
                } else if let card = route.card {
                    if let source = route.source {
                        TitlePage(card: card).navigationTransition(.zoom(sourceID: source, in: zoom))
                    } else {
                        TitlePage(card: card)
                    }
                }
            }
        }
        .environment(\.zoom, zoom)
        .onAppear { isShown = true }
        .onDisappear { isShown = false }
        .onChange(of: session.opening) { _, card in
            // Only the stack in front answers, and not when it shows this title already.
            guard let card, isShown, inChat == session.chat.coversTabs else { return }
            session.opening = nil
            if path.last?.card?.id != card.id { path.append(Route(card)) }
        }
    }
}

extension View {
    @ViewBuilder func zoomSource(_ route: Route, _ zoom: Namespace.ID?, radius: CGFloat = 14) -> some View {
        if let zoom {
            matchedTransitionSource(id: route.source ?? "", in: zoom) { $0.clipShape(.rect(cornerRadius: radius)) }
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
                    .foregroundStyle(.muted)
            }
        }
        .clipShape(.rect(cornerRadius: 14))
        .accessibilityHidden(true)
    }
}
