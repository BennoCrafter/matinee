import SwiftUI

struct TitlePage: View {
    /// What the list already knew: the page is never empty while it loads.
    let card: Card
    @Environment(Session.self) private var session
    @Environment(\.palette) private var appPalette
    @State private var title: Title?
    @State private var artwork: Artwork?
    @State private var failure: Failure?
    @State private var flow = LogFlow()
    @State private var wide = false
    /// Here and not at its button: turning the device rebuilds the header.
    @State private var trailer: Title.Trailer?

    var body: some View {
        let layout = session.me?.settings.detail ?? .poster
        ScrollView {
            TitleContent(card: current, title: title, layout: layout, failure: failure, wide: wide) { trailer = $0 }
        }
        .onWide(740) { wide = $0 }
        .ignoresSafeArea(edges: layout == .stage ? .top : [])
        .background { ArtworkBackground(artwork: artwork) }
        .themed(artwork?.palette ?? appPalette)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            Menu("More", systemImage: "ellipsis") {
                ListButtons(card: current, flow: flow)
                if let url = URL(string: "https://www.themoviedb.org/\(card.id.replacing("-", with: "/"))") {
                    Link(destination: url) { Label("Open at TMDB", systemImage: "safari") }
                }
            }
        }
        .logDialogs(flow)
        .fullScreenCover(item: $trailer) { TrailerPage(trailer: $0) }
        .refreshable { await load() }
        .task(id: session.revision) { await load() }
        .task {
            let art = await Artwork.load(session.image(card.poster, .w185))
            withAnimation(.easeIn(duration: 0.5)) { artwork = art }
        }
    }

    private var current: Card { title?.card ?? card }

    private func load() async {
        do {
            let fresh: Title = try await session.get("titles/\(card.id)")
            withAnimation { title = fresh }
            failure = nil
        } catch {
            if !error.isCancellation { failure = Failure(error) { Task { await load() } } }
        }
    }
}

/// Everything on the page, in the order the layout wants it. The settings show it small.
struct TitleContent: View {
    var card: Card
    var title: Title?
    var layout: Settings.Detail
    var failure: Failure?
    /// Only the parts that differ between the layouts.
    var brief = false
    var wide = false
    var play: (Title.Trailer) -> Void = { _ in }

    var body: some View {
        if wide, layout == .poster {
            HStack(alignment: .top, spacing: 40) {
                Poster(card: card, radius: 20).frame(width: 290).shadow(color: .black.opacity(0.28), radius: 22, y: 12)
                VStack(alignment: .leading, spacing: 32) {
                    TitleHeader(card: card, title: title, layout: layout, wide: true, play: play).padding(.horizontal, 20)
                    parts
                }
                .frame(maxWidth: 680, alignment: .leading)
            }
            .padding(.leading, 40).padding(.trailing, 20).padding(.vertical, 24)
            .frame(maxWidth: .infinity)
        } else {
            VStack(alignment: .leading, spacing: layout == .compact ? 24 : 32) {
                TitleHeader(card: card, title: title, layout: layout, wide: wide, play: play)
                parts.frame(maxWidth: wide ? 760 : .infinity).frame(maxWidth: .infinity)
            }
            .padding(.bottom, 32)
        }
    }

    private var parts: some View {
        VStack(alignment: .leading, spacing: layout == .compact ? 24 : 32) {
            if let title {
                Group {
                    if !brief { StaleNote(failure: failure) }
                    // The poster page starts with what is yours, the stage with what it is about.
                    if layout == .stage { Overview(title: title) }
                    OffersSection(offers: brief ? Array(title.offers.prefix(2)) : title.offers)
                    if !brief { yours(title) }
                    if layout != .stage { Overview(title: title) }
                    if !brief { CastSection(cast: title.cast) }
                }
                .padding(.horizontal, 20)
            } else {
                LoadingOrFailed(failure: failure)
            }
        }
    }

    @ViewBuilder private func yours(_ title: Title) -> some View {
        if card.kind == .tv { EpisodesSection(title: title) }
        if !title.entries.isEmpty { EntriesSection(entries: title.entries) }
        if card.kind == .tv { ShowRating(title: title) }
    }
}

private struct Overview: View {
    var title: Title

    var body: some View {
        if !title.overview.isEmpty || !title.tagline.isEmpty {
            VStack(alignment: .leading, spacing: 10) {
                SectionTitle("What it's about")
                if !title.tagline.isEmpty { Text(title.tagline).font(.headline).foregroundStyle(.muted) }
                if !title.overview.isEmpty { Text(title.overview) }
                if title.original != title.card.title, !title.original.isEmpty {
                    Text("Original title: \(title.original)").font(.footnote).foregroundStyle(.muted)
                }
            }
        }
    }
}

private struct EntriesSection: View {
    var entries: [Entry]
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @State private var all = false

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle("Your entries")
            ForEach(all ? entries : Array(entries.prefix(3))) { entry in
                Button { session.editing = entry } label: {
                    VStack(alignment: .leading, spacing: 5) {
                        if let date = entry.date.flatMap(Day.date) {
                            Text(date, format: .dateTime.day().month(.wide).year()).font(.headline)
                        } else {
                            Text("No date").font(.headline)
                        }
                        entry.part?.font(.subheadline).foregroundStyle(.muted)
                        EntryNotes(entry: entry)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .overlay(alignment: .topTrailing) { EditMark() }
                    .padding(16).cardBackground(palette).contentShape(.rect)
                    .accessibilityElement(children: .combine)
                }
                .buttonStyle(.plain)
            }
            if entries.count > 3, !all {
                Button("Show all \(entries.count)") { withAnimation { all = true } }.buttonStyle(.glass)
            }
        }
    }
}

private struct ShowRating: View {
    var title: Title
    @Environment(\.palette) private var palette

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle("The whole show")
            SavedRating(id: title.card.id, season: nil, rating: title.rating, entries: title.entries)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 16).padding(.vertical, 10).cardBackground(palette)
        }
    }
}

/// Rates a show or one season as a whole. The server keeps it in a diary entry.
struct SavedRating: View {
    var id: String
    var season: Int?
    var rating: Int?
    /// Where to look up the entry that was rated, to offer a mood and note.
    var entries: [Entry]
    @Environment(Session.self) private var session
    @State private var draft: Int?
    @State private var rated: Int?
    @State private var failure: Failure?

    init(id: String, season: Int?, rating: Int?, entries: [Entry] = []) {
        self.id = id
        self.season = season
        self.rating = rating
        self.entries = entries
        _draft = State(initialValue: rating)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            RatingControl(rating: $draft)
            // Read from the page: the sheet may have changed it since.
            if draft != nil, let entry = entries.first(where: { $0.id == rated }) {
                Button("Add a mood or note", systemImage: "square.and.pencil") { session.editing = entry }
                    .buttonStyle(.glass).padding(.bottom, 6)
            }
        }
            .onChange(of: rating) { draft = rating }
            .task(id: draft) {
                guard draft != rating else { return }
                try? await Task.sleep(for: .milliseconds(500))
                if draft != rating, !Task.isCancelled { save() }
            }
            // A page that closes right after the tap still saves it.
            .onDisappear { if draft != rating { save() } }
            .failureAlert($failure)
    }

    private func save() {
        var body: [String: Any] = ["rating": draft as Any? ?? NSNull()]
        if let season { body["season"] = season }
        Task {
            do {
                let answer: Rated = try await session.post("titles/\(id)/rating", body)
                withAnimation { rated = answer.entry.id }
                session.revision += 1
            } catch {
                draft = rating
                failure = Failure(error)
            }
        }
    }
}

private struct CastSection: View {
    var cast: [Title.Person]
    @Environment(\.palette) private var palette
    @ScaledMetric private var width = 104

    var body: some View {
        if !cast.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                SectionTitle("Cast")
                ScrollView(.horizontal) {
                    LazyHStack(alignment: .top, spacing: 14) {
                        ForEach(cast, id: \.self) { person in
                            VStack(alignment: .leading, spacing: 3) {
                                Photo(path: person.photo, name: person.name).frame(width: min(width, 170), height: min(width, 170) * 1.25)
                                Text(person.name).font(.subheadline.weight(.semibold))
                                Text(person.role).font(.footnote).foregroundStyle(.muted)
                            }
                            .lineLimit(2)
                            .frame(width: min(width, 170), alignment: .leading)
                            .accessibilityElement(children: .combine)
                        }
                    }
                }
                .scrollIndicators(.hidden)
                .scrollClipDisabled()
            }
        }
    }
}
