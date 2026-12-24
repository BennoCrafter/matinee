import SwiftUI

/// The named lists on top, the watchlist below.
struct ListsPage: View {
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @State private var saved: [Saved]?
    @State private var failure: Failure?
    @State private var making = false

    var body: some View {
        TitleStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    tiles
                    SectionTitle("Watchlist").padding(.horizontal, 20)
                    StaleNote(failure: saved == nil ? nil : failure).padding(.horizontal, 20)
                    if let saved {
                        TitleGrid(place: "watchlist", saved: saved) {
                            ContentUnavailableView(
                                "Your watchlist is empty", systemImage: "bookmark",
                                description: Text("Save films and shows from the search or their page."))
                        }
                    } else {
                        LoadingOrFailed(failure: failure)
                    }
                }
                .padding(.bottom, ChatButton.room)
            }
            .background { palette.background.color.ignoresSafeArea() }
            .navigationTitle("Lists")
            .toolbarTitleDisplayMode(.inlineLarge)
            .resizesPosters()
            .refreshable {
                await session.loadLists()
                await load()
            }
            .overlay(alignment: .bottomTrailing) { ChatButton() }
            .ignoresSafeArea(.keyboard)
            .task(id: session.revision) { await load() }
            .sheet(isPresented: $making) { ListEditor() }
        }
    }

    private var tiles: some View {
        ScrollView(.horizontal) {
            HStack(spacing: 14) {
                ForEach(session.lists) { list in
                    NavigationLink(value: Route(list)) { ListTile(list: list) }.buttonStyle(.plain)
                }
                Button { making = true } label: {
                    VStack(spacing: 6) {
                        Image(systemName: "plus").font(.title2.weight(.semibold))
                        Text("New list").font(.headline)
                    }
                    .padding(.horizontal, 20).frame(minWidth: 140, maxHeight: .infinity)
                    .overlay { RoundedRectangle(cornerRadius: 22).strokeBorder(palette.control.color, lineWidth: 2) }
                    .contentShape(.rect)
                }
                .buttonStyle(.plain)
            }
            .frame(minHeight: 150)
            .fixedSize(horizontal: false, vertical: true)
        }
        .contentMargins(.horizontal, 20, for: .scrollContent)
        .scrollIndicators(.hidden)
        .scrollClipDisabled()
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

struct ListTile: View {
    var list: NamedList
    @Environment(\.dynamicTypeSize) private var type

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: -33) {
                ForEach(list.posters, id: \.self) { Poster(path: $0, title: "", size: .w185, radius: 8).frame(width: 78) }
            }
            .frame(height: 117, alignment: .leading)
            .padding(.bottom, 8)
            Text(verbatim: list.name).font(.system(.title3, design: .rounded, weight: .black))
            Text("\(Text("\(list.count) titles")) · \(list.whose)").font(.footnote.weight(.semibold))
        }
        .lineLimit(1)
        .padding(.horizontal, 16).padding(.bottom, 14)
        .frame(width: type.isAccessibilitySize ? 300 : 200, alignment: .leading)
        .foregroundStyle(tone.text)
        .background(tone.ground)
        .clipShape(.rect(cornerRadius: 22))
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }

    private var tone: Slide.Tone { [.mustard, .petrol, .coral, .red][list.id % 4] }
}

extension NamedList {
    /// Who is on it, told to the person looking at it.
    var whose: Text {
        if !member { return Text("by \(people.first?.name ?? "")") }
        return people.count == 1 ? Text("just you") : Text(verbatim: people.map(\.name).joined(separator: ", "))
    }
}
