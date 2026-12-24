import SwiftUI

struct SearchPage: View {
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @Environment(\.horizontalSizeClass) private var width
    @State private var text = ""
    @State private var results: [Card]?
    @State private var failure: Failure?
    @FocusState private var typing: Bool

    private struct Query: Equatable {
        var text: String
        var revision: Int
    }

    var body: some View {
        TitleStack {
            List {
                if let failure {
                    LoadingOrFailed(failure: failure).listRowBackground(Color.clear).listRowSeparator(.hidden)
                } else {
                    ForEach(results ?? []) { SearchRow(card: $0) }
                        .listRowBackground(Color.clear)
                        .listRowSeparatorTint(palette.line.color)
                }
            }
            .listStyle(.plain)
            .scrollContentBackground(.hidden)
            .background { palette.background.color.ignoresSafeArea() }
            .overlay {
                if failure == nil {
                    if query.isEmpty {
                        ContentUnavailableView("What did you watch?", systemImage: "popcorn", description: Text("Films and shows, by title."))
                    } else if results?.isEmpty == true {
                        ContentUnavailableView("No film or show has this title", systemImage: "magnifyingglass")
                    } else if results == nil {
                        ProgressView()
                    }
                }
            }
            .readable()
            .scrollDismissesKeyboard(.immediately)
            .navigationTitle("Search")
            .toolbarTitleDisplayMode(.inlineLarge)
        }
        // By itself a wide window hides the field behind a button.
        .searchable(text: $text, placement: width == .regular ? .navigationBarDrawer(displayMode: .always) : .automatic, prompt: "Film or show")
        .searchFocused($typing)
        // A keyboard left open would keep its space on the other pages.
        .onChange(of: session.tab) { if session.tab != .search { typing = false } }
        .task(id: session.searches) {
            // The field appears a moment after its tab and can't take the cursor before.
            guard session.searches > 0, (try? await Task.sleep(for: .milliseconds(300))) != nil else { return }
            typing = true
        }
        .autocorrectionDisabled()
        // A new letter cancels the request of the one before.
        .task(id: Query(text: query, revision: session.revision)) { await search() }
    }

    private var query: String { text.trimmingCharacters(in: .whitespaces) }

    private func search() async {
        guard !query.isEmpty else { results = nil; failure = nil; return }
        do {
            try await Task.sleep(for: .milliseconds(250))
            results = try await session.get("search", ["q": query])
            failure = nil
        } catch {
            if !error.isCancellation { failure = Failure(error) { Task { await search() } } }
        }
    }
}

private struct SearchRow: View {
    var card: Card
    @Environment(\.zoom) private var zoom
    @Environment(\.locale) private var locale
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        let route = Route(card, from: "search")
        let layout = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading)) : AnyLayout(HStackLayout(spacing: 4))
        layout {
            HStack(spacing: 14) {
                Poster(card: card, size: .w185, radius: 8).frame(width: 56).zoomSource(route, zoom, radius: 8)
                VStack(alignment: .leading, spacing: 3) {
                    Text(card.title).font(.headline).lineLimit(3)
                    HStack(spacing: 5) {
                        Image(systemName: card.kind == .tv ? "tv" : "film").imageScale(.small)
                            .accessibilityLabel(card.kind == .tv ? "Show" : "Film")
                        Text(card.facts(locale, genres: 1))
                    }
                    .font(.subheadline).foregroundStyle(.muted)
                }
                Spacer(minLength: 0)
            }
            .accessibilityElement(children: .combine)
            // Behind the text, or the list adds an arrow to the row.
            .background { NavigationLink(value: route) { EmptyView() }.opacity(0) }
            HStack(spacing: 0) {
                BookmarkButton(card: card)
                QuickLogButton(card: card)
            }
        }
        .listRowInsets(.init(top: 8, leading: 20, bottom: 8, trailing: 12))
    }
}
