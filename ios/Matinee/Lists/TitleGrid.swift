import SwiftUI

/// The titles of a list as posters, with filters.
struct TitleGrid<Empty: View>: View {
    /// Tells apart the zoom sources of the watchlist and the other lists.
    var place: String
    var saved: [Saved]
    @ViewBuilder var empty: Empty
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var filter = TitleFilter()
    @AppStorage("posterSize") private var size = PosterSize.standard

    var body: some View {
        let shown = saved.filter(filter.matches)
        VStack(alignment: .leading, spacing: 18) {
            if saved.isEmpty {
                empty
            } else {
                filterBar
                if shown.isEmpty {
                    ContentUnavailableView {
                        Label("Nothing matches", systemImage: "line.3.horizontal.decrease")
                    } actions: {
                        Button("Show everything") { filter = .init() }.buttonStyle(.glass)
                    }
                } else {
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: PosterSize.widths[min(max(size, 0), PosterSize.widths.count - 1)] * (typeSize.isAccessibilitySize ? 1.5 : 1)), spacing: size < 2 ? 12 : 16, alignment: .top)], spacing: 22) {
                        ForEach(shown) { SavedCell(saved: $0, place: place, small: size < 2) }
                    }
                    .padding(.horizontal, 20)
                    .animation(.default, value: filter)
                }
            }
        }
    }

    private var filterBar: some View {
        ScrollView(.horizontal) {
            HStack(spacing: 8) {
                Toggle("Films", isOn: kind(.movie))
                Toggle("Shows", isOn: kind(.tv))
                Toggle("Watchable now", isOn: $filter.watchable)
            }
            .toggleStyle(FilterStyle())
        }
        .contentMargins(.horizontal, 20, for: .scrollContent)
        .scrollIndicators(.hidden)
        .scrollClipDisabled()
        .sensoryFeedback(.selection, trigger: filter)
    }

    private func kind(_ kind: Kind) -> Binding<Bool> {
        Binding { filter.kind == kind } set: { filter.kind = $0 ? kind : nil }
    }
}

extension View {
    /// Makes the posters on a page larger and smaller, by pinching and from the menu.
    func resizesPosters() -> some View { modifier(PosterResizing()) }
}

private struct PosterResizing: ViewModifier {
    @AppStorage("posterSize") private var size = PosterSize.standard
    /// The size a pinch started from.
    @GestureState private var pinched: Int?

    func body(content: Content) -> some View {
        content
            .toolbar {
                Menu("Poster size", systemImage: "square.grid.2x2") {
                    Button("Larger posters", systemImage: "plus.magnifyingglass") { resize(size + 1) }
                        .keyboardShortcut("+").disabled(size == PosterSize.widths.count - 1)
                    Button("Smaller posters", systemImage: "minus.magnifyingglass") { resize(size - 1) }
                        .keyboardShortcut("-").disabled(size == 0)
                }
                .menuActionDismissBehavior(.disabled)
            }
            .simultaneousGesture(pinch)
            .sensoryFeedback(.selection, trigger: size)
    }

    private func resize(_ new: Int) {
        withAnimation(.snappy) { size = min(max(new, 0), PosterSize.widths.count - 1) }
    }

    private var pinch: some Gesture {
        MagnifyGesture()
            .updating($pinched) { _, start, _ in start = start ?? size }
            .onChanged { value in
                let start = pinched ?? size
                let new = PosterSize.step(from: start, magnification: value.magnification)
                if new != size { resize(new) }
            }
    }
}

nonisolated enum PosterSize {
    /// The narrowest a poster gets in each step.
    static let widths: [CGFloat] = [76, 104, 150, 220]
    static let standard = 2

    static func step(from start: Int, magnification: CGFloat) -> Int {
        let steps = (log(max(magnification, 0.01)) / log(1.35)).rounded()
        return min(max(start + Int(steps), 0), widths.count - 1)
    }
}

nonisolated struct TitleFilter: Equatable, Sendable {
    var kind: Kind?
    var watchable = false

    func matches(_ saved: Saved) -> Bool {
        (kind == nil || saved.title.kind == kind) && (!watchable || saved.title.watch?.mine == true)
    }
}

private struct FilterStyle: ToggleStyle {
    @Environment(\.palette) private var palette

    @ViewBuilder func makeBody(configuration: Configuration) -> some View {
        let button = Button { configuration.isOn.toggle() } label: {
            configuration.label.font(.subheadline.weight(.semibold))
                .foregroundStyle(configuration.isOn ? palette.onAccent.color : palette.text.color)
                .padding(.vertical, 3)
        }
        .accessibilityAddTraits(configuration.isOn ? .isSelected : [])
        if configuration.isOn { button.buttonStyle(.glassProminent) } else { button.buttonStyle(.glass) }
    }
}

private struct SavedCell: View {
    var saved: Saved
    var place: String
    var small: Bool
    @Environment(Session.self) private var session
    @Environment(\.zoom) private var zoom
    @Environment(\.openURL) private var openURL
    @State private var flow = LogFlow()

    var body: some View {
        let card = saved.title, route = Route(card, from: "list \(place) ")
        NavigationLink(value: route) {
            VStack(alignment: .leading, spacing: 8) {
                // On the watchlist itself all of them would have it.
                Poster(card: card).savedBadge(place == "watchlist" ? nil : card).zoomSource(route, zoom)
                VStack(alignment: .leading, spacing: 2) {
                    Text(card.title).font(small ? .caption.weight(.semibold) : .headline).lineLimit(2)
                    if !small, let watch = card.watch, watch.mine { OfferLine(offer: watch).font(.subheadline).foregroundStyle(.muted) }
                }
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .contextMenu {
            Button(card.kind == .movie ? "Log" : "Log the next episode", systemImage: "plus") { flow.logNext(card, in: session) }
            if let watch = card.watch, let url = watch.url.flatMap(URL.init(string:)) {
                Button { openURL(url) } label: { Label { watch.action } icon: { Image(systemName: "play") } }
            }
            ListButtons(card: card, flow: flow)
        }
        .logDialogs(flow)
    }
}

/// The watchlist and my other lists, for the menus of a title.
struct ListButtons: View {
    var card: Card
    var flow: LogFlow
    @Environment(Session.self) private var session

    var body: some View {
        Button(card.listed ? "Remove from my watchlist" : "Add to my watchlist", systemImage: card.listed ? "bookmark.slash" : "bookmark") {
            flow.setListed(card, !card.listed, in: session)
        }
        if session.lists.contains(where: \.member) {
            Menu("Lists", systemImage: "list.bullet") { ListToggles(card: card, flow: flow) }
        }
    }
}

struct ListToggles: View {
    var card: Card
    var flow: LogFlow
    @Environment(Session.self) private var session

    var body: some View {
        ForEach(session.lists.filter(\.member)) { list in
            Toggle(isOn: Binding { card.lists.contains(list.id) } set: { flow.put(card, on: list, $0, in: session) }) { Text(verbatim: list.name) }
        }
    }
}

struct BookmarkButton: View {
    var card: Card
    @Environment(Session.self) private var session
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var flow = LogFlow()
    /// Shows the tap at once, until the server's answer is on the page.
    @State private var pending: Bool?

    var body: some View {
        let listed = pending ?? card.listed
        Button {
            guard !flow.busy else { return }
            pending = !listed
            flow.setListed(card, !listed, in: session)
        } label: {
            Image(systemName: listed ? "bookmark.fill" : "bookmark")
                .font(.system(size: 24, weight: .medium)).foregroundStyle(.tint)
                .contentTransition(reduceMotion ? .opacity : .symbolEffect(.replace))
                .frame(minWidth: 44, minHeight: 48).contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(listed ? "Remove \(card.title) from my watchlist" : "Add \(card.title) to my watchlist")
        .logDialogs(flow)
        .onChange(of: card.listed) { pending = nil }
        .onChange(of: flow.failure?.id) { if flow.failure != nil { pending = nil } }
    }
}
