import SwiftUI

struct WatchlistPage: View {
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var saved: [Saved]?
    @State private var failure: Failure?
    @State private var filter = WatchlistFilter()

    var body: some View {
        TitleStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    StaleNote(failure: saved == nil ? nil : failure).padding(.horizontal, 20)
                    if let saved {
                        if !saved.isEmpty { filterBar }
                        grid(saved.filter(filter.matches), empty: saved.isEmpty)
                    } else {
                        LoadingOrFailed(failure: failure)
                    }
                }
                .padding(.bottom, ChatButton.room)
            }
            .background(palette.background.color, ignoresSafeAreaEdges: .all)
            .navigationTitle("Watchlist")
            .toolbarTitleDisplayMode(.inlineLarge)
            .refreshable { await load() }
            .overlay(alignment: .bottomTrailing) { ChatButton() }
            .task(id: session.revision) { await load() }
        }
    }

    private var filterBar: some View {
        ScrollView(.horizontal) {
            HStack(spacing: 8) {
                Toggle("Films", isOn: kind(.movie))
                Toggle("Shows", isOn: kind(.tv))
                Toggle("Watchable now", isOn: $filter.watchable)
                Toggle("Shared", isOn: $filter.shared)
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

    @ViewBuilder private func grid(_ saved: [Saved], empty: Bool) -> some View {
        if empty {
            ContentUnavailableView(
                "Your watchlist is empty", systemImage: "bookmark",
                description: Text("Save films and shows from the search or their page."))
        } else if saved.isEmpty {
            ContentUnavailableView {
                Label("Nothing matches", systemImage: "line.3.horizontal.decrease")
            } actions: {
                Button("Show everything") { filter = .init() }.buttonStyle(.glass)
            }
        } else {
            LazyVGrid(columns: [GridItem(.adaptive(minimum: typeSize.isAccessibilitySize ? 240 : 150), spacing: 16, alignment: .top)], spacing: 22) {
                ForEach(saved) { SavedCell(saved: $0) }
            }
            .padding(.horizontal, 20)
            .animation(.default, value: filter)
        }
    }

    private func load() async {
        if saved == nil { saved = session.cached("watchlist") }
        do {
            let fresh: [Saved] = try await session.get("watchlist", cacheAs: "watchlist")
            withAnimation { saved = fresh }
            failure = nil
        } catch {
            if !error.isCancellation { failure = Failure(error) { Task { await load() } } }
        }
    }
}

nonisolated struct WatchlistFilter: Equatable, Sendable {
    var kind: Kind?
    var watchable = false
    var shared = false

    func matches(_ saved: Saved) -> Bool {
        (kind == nil || saved.title.kind == kind) && (!watchable || saved.title.watch?.mine == true) && (!shared || saved.shared)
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
    @Environment(Session.self) private var session
    @Environment(\.zoom) private var zoom
    @Environment(\.openURL) private var openURL
    @State private var flow = LogFlow()

    var body: some View {
        let card = saved.title, route = Route(card, from: "list")
        NavigationLink(value: route) {
            VStack(alignment: .leading, spacing: 8) {
                Poster(card: card).zoomSource(route, zoom)
                VStack(alignment: .leading, spacing: 2) {
                    Text(card.title).font(.headline).lineLimit(2)
                    if let watch = card.watch, watch.mine { OfferLine(offer: watch).font(.subheadline).foregroundStyle(.muted) }
                    if saved.shared { Label("Shared", systemImage: "person.2").font(.footnote).foregroundStyle(.muted) }
                }
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .contextMenu {
            Button(card.kind == .movie ? "Seen" : "Next episode seen", systemImage: "checkmark.circle") { flow.logNext(card, in: session) }
            if let watch = card.watch, let url = watch.url.flatMap(URL.init(string:)) {
                Button { openURL(url) } label: { Label { watch.action } icon: { Image(systemName: "play") } }
            }
            WatchlistButtons(card: card, mine: saved.mine, shared: saved.shared, flow: flow)
        }
        .logDialogs(flow)
    }
}

/// The two lists of a title, for menus.
struct WatchlistButtons: View {
    var card: Card
    var mine: Bool
    var shared: Bool
    var flow: LogFlow
    @Environment(Session.self) private var session

    var body: some View {
        Button(mine ? "Remove from my watchlist" : "Add to my watchlist", systemImage: mine ? "bookmark.slash" : "bookmark") {
            flow.setListed(card, !mine, shared: false, in: session)
        }
        Button(shared ? "Remove from the shared list" : "Add to the shared list", systemImage: shared ? "person.2.slash" : "person.2") {
            flow.setListed(card, !shared, shared: true, in: session)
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
            flow.setListed(card, !listed, shared: false, in: session)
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
