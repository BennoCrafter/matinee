import SwiftUI

struct StartPage: View {
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @State private var home: Home?
    @State private var failure: Failure?
    @State private var settings = false

    var body: some View {
        TitleStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 32) {
                    StaleNote(failure: home == nil ? nil : failure).padding(.horizontal, 20)
                    if let home { sections(home) } else { LoadingOrFailed(failure: failure) }
                }
                .padding(.bottom, 24)
            }
            .background(palette.background.color, ignoresSafeAreaEdges: .all)
            .navigationTitle("Up next")
            .toolbarTitleDisplayMode(.inlineLarge)
            .toolbar {
                Button("Settings", systemImage: "person.crop.circle") { settings = true }
            }
            .refreshable { await load() }
            .task(id: session.revision) { await load() }
        }
        .sheet(isPresented: $settings) { SettingsPage() }
    }

    @ViewBuilder private func sections(_ home: Home) -> some View {
        if home.next.isEmpty, home.tonight.isEmpty, home.recent.isEmpty {
            ContentUnavailableView(
                "Nothing here yet", systemImage: "popcorn",
                description: Text("Search for something you have seen. One tap puts it into your diary."))
        }
        if !home.next.isEmpty {
            ScrollView(.horizontal) {
                LazyHStack(alignment: .top, spacing: 16) {
                    ForEach(home.next) { UpNextCard(next: $0) }
                }
                .scrollTargetLayout()
            }
            .contentMargins(.horizontal, 20, for: .scrollContent)
            .scrollTargetBehavior(.viewAligned)
            .scrollIndicators(.hidden)
            .scrollClipDisabled()
        }
        if !home.tonight.isEmpty {
            VStack(alignment: .leading, spacing: 14) {
                SectionTitle("Tonight")
                ForEach(home.tonight) { TonightRow(pick: $0) }
            }
            .padding(.horizontal, 20)
        }
        if !home.recent.isEmpty {
            VStack(alignment: .leading, spacing: 14) {
                SectionTitle("Lately")
                ForEach(home.recent) { entry in
                    Button { session.editing = entry } label: { EntryLine(entry: entry, showsDate: true) }
                        .buttonStyle(.plain)
                }
            }
            .padding(.horizontal, 20)
        }
    }

    private func load() async {
        if home == nil { home = session.cached("home") }
        do {
            let fresh: Home = try await session.get("home", cacheAs: "home")
            withAnimation { home = fresh }
            failure = nil
        } catch {
            if !error.isCancellation { failure = Failure(error) { Task { await load() } } }
        }
    }
}

private struct UpNextCard: View {
    var next: Home.Next
    @Environment(Session.self) private var session
    @Environment(\.zoom) private var zoom
    @State private var flow = LogFlow()

    var body: some View {
        let route = Route(next.title, from: "next")
        VStack(alignment: .leading, spacing: 10) {
            NavigationLink(value: route) {
                Poster(card: next.title, radius: 18).zoomSource(route, zoom, radius: 18)
                    .shadow(color: .black.opacity(0.22), radius: 12, y: 8)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(next.title.title)
            HStack(alignment: .top, spacing: 8) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(next.title.title).font(.headline).lineLimit(2)
                    episodeLine(next.season, next.episode, next.episode_title).font(.subheadline).foregroundStyle(.secondary).lineLimit(2)
                    if next.left > 1 {
                        Text("\(next.left) episodes left").font(.footnote).foregroundStyle(.secondary)
                    }
                }
                Spacer(minLength: 0)
                CheckButton(label: Text("Log S\(next.season) E\(next.episode) of \(next.title.title)"), flow: flow) {
                    flow.save(.init(card: next.title, season: next.season, episode: next.episode), in: session)
                }
            }
        }
        .containerRelativeFrame(.horizontal) { width, _ in min(width * 0.68, 320) }
        .padding(.vertical, 8)
    }
}

private struct TonightRow: View {
    var pick: Home.Pick
    @Environment(\.zoom) private var zoom

    var body: some View {
        let route = Route(pick.title, from: "tonight")
        NavigationLink(value: route) {
            HStack(spacing: 14) {
                Poster(card: pick.title, radius: 10).frame(width: 74).zoomSource(route, zoom, radius: 10)
                VStack(alignment: .leading, spacing: 3) {
                    Text(pick.title.title).font(.headline)
                    pick.reason.text.font(.subheadline).foregroundStyle(.secondary)
                    if let watch = pick.title.watch, watch.mine {
                        OfferLine(offer: watch).font(.footnote).foregroundStyle(.secondary)
                    }
                }
                Spacer(minLength: 0)
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
    }
}
