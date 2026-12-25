import SwiftUI

struct EpisodesSection: View {
    var title: Title
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @State private var picked: Int?
    @State private var episodes: [Episode]?
    /// The season `episodes` belongs to.
    @State private var loaded: Int?
    @State private var failure: Failure?
    @State private var flow = LogFlow()

    private struct Load: Equatable {
        var season: Int?
        var revision: Int
    }

    var body: some View {
        if let season {
            VStack(alignment: .leading, spacing: 12) {
                header(season)
                ProgressView(value: Double(min(season.seen, season.aired)), total: Double(max(season.aired, 1)))
                    .accessibilityLabel("Progress")
                    .accessibilityValue(Text("\(season.seen) of \(season.aired) episodes seen"))
                VStack(spacing: 0) {
                    if loaded == season.n, let episodes {
                        ForEach(episodes) { episode in
                            if episode.n != episodes.first?.n { Divider().overlay(palette.line.color) }
                            EpisodeRow(card: title.card, season: season.n, episode: episode, own: title.entries.first { $0.season == season.n && $0.episode == episode.n }) {
                                hasEarlierUnseen(season: season.n, episode: episode.n, seasons: title.seasons, episodes: episodes)
                            }
                        }
                    } else {
                        LoadingOrFailed(failure: failure)
                    }
                }
                .padding(.leading, 16).padding(.trailing, 8).cardBackground(palette)
                if season.aired > 0 {
                    VStack(alignment: .leading, spacing: 0) {
                        ViewThatFits(in: .horizontal) {
                            HStack { Text("This season").font(.headline); Spacer(); logSeason(season) }
                            VStack(alignment: .leading) { Text("This season").font(.headline); logSeason(season) }
                        }
                        SavedRating(id: title.card.id, season: season.n, rating: season.rating, entries: title.entries).id(season.n)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 16).padding(.vertical, 12).cardBackground(palette)
                }
            }
            .task(id: Load(season: season.n, revision: session.revision)) { await load(season.n) }
        }
    }

    /// Picked, else where one is, else the last one.
    private var season: Season? {
        let wanted = picked ?? title.next?.season
        return title.seasons.first { $0.n == wanted } ?? title.seasons.last { $0.aired > 0 } ?? title.seasons.first
    }

    private func header(_ season: Season) -> some View {
        HStack {
            if title.seasons.count > 1 {
                Menu {
                    Picker("Season", selection: Binding { season.n } set: { picked = $0 }) {
                        ForEach(title.seasons) { season in
                            Text(verbatim: "\(season.name) · \(season.seen)/\(season.aired)").tag(season.n)
                        }
                    }
                } label: {
                    HStack(spacing: 6) {
                        Text(season.name).font(.title2.bold()).multilineTextAlignment(.leading)
                        Image(systemName: "chevron.up.chevron.down").font(.footnote.bold())
                    }
                }
                .accessibilityLabel("Season").accessibilityValue(season.name)
            } else {
                Text(season.name).font(.title2.bold()).accessibilityAddTraits(.isHeader)
            }
            Spacer()
            Text("\(season.seen) of \(season.aired)").font(.subheadline).foregroundStyle(.muted).accessibilityHidden(true)
            Menu("Whole season", systemImage: "ellipsis") {
                let target = LogFlow.Target(card: title.card, season: season.n)
                logSeason(season)
                if season.seen < season.aired {
                    Button("Mark the season as seen", systemImage: "eye") { flow.setSeen(target, true, in: session) }
                }
                if season.seen > 0 {
                    Button("Mark the season as unseen", systemImage: "eye.slash") { flow.setSeen(target, false, in: session) }
                }
            }
            .labelStyle(.iconOnly).frame(minWidth: 44, minHeight: 44)
            .disabled(season.aired == 0)
            .logDialogs(flow)
        }
    }

    private func logSeason(_ season: Season) -> some View {
        Button(season.n == 0 ? "Log the specials" : "Log season \(season.n)", systemImage: "plus") {
            flow.logWhole(title.card, season: season.n, of: title.seasons, in: session)
        }
        .buttonStyle(.glass)
    }

    private func load(_ season: Int) async {
        do {
            let fresh: [Episode] = try await session.get("titles/\(title.card.id)/season/\(season)")
            withAnimation(loaded == season ? .default : nil) { episodes = fresh; loaded = season }
            // Seeing the last episode must not turn the page to the next season.
            if picked == nil { picked = season }
            failure = nil
        } catch {
            if !error.isCancellation { failure = Failure(error) { Task { await load(season) } } }
        }
    }
}

private struct EpisodeRow: View {
    var card: Card
    var season: Int
    var episode: Episode
    /// The newest entry for it.
    var own: Entry?
    var earlierUnseen: () -> Bool
    @Environment(Session.self) private var session
    @State private var flow = LogFlow()
    @State private var open = false

    var body: some View {
        let target = LogFlow.Target(card: card, season: season, episode: episode.n)
        HStack(alignment: .top, spacing: 10) {
            VStack(alignment: .leading, spacing: 0) {
                Button { withAnimation { open.toggle() } } label: {
                    HStack(alignment: .firstTextBaseline, spacing: 10) {
                        Text("\(episode.n)").font(.headline).monospacedDigit().foregroundStyle(.muted).frame(minWidth: 24, alignment: .leading)
                        VStack(alignment: .leading, spacing: 3) {
                            Text(episode.title).font(.body.weight(.medium)).multilineTextAlignment(.leading)
                            if let air = episode.air.flatMap(Day.date) {
                                Text(air, format: .dateTime.day().month().year()).font(.footnote).foregroundStyle(.muted)
                            }
                            if open, !episode.overview.isEmpty {
                                Text(episode.overview).font(.subheadline).multilineTextAlignment(.leading).padding(.top, 4)
                            }
                        }
                        Spacer(minLength: 0)
                    }
                    .padding(.vertical, 12).contentShape(.rect)
                    .accessibilityElement(children: .combine)
                }
                .buttonStyle(.plain)
                .accessibilityHint(episode.overview.isEmpty ? "" : open ? "Hides the summary" : "Shows the summary")
                if open, episode.aired {
                    Button("Rate or comment", systemImage: "square.and.pencil", action: comment).buttonStyle(.glass)
                        .padding(.leading, 34).padding(.bottom, 12)
                }
            }
            if episode.aired {
                LogButton(
                    label: episode.seen ? Text("Mark episode \(episode.n) as unseen") : Text("Log episode \(episode.n)"),
                    symbol: "circle", seen: episode.seen, flow: flow
                ) {
                    if episode.seen { flow.setSeen(target, false, in: session) } else {
                        flow.log(target, earlierUnseen: earlierUnseen(), in: session)
                    }
                }
                .padding(.top, 3)
            }
        }
        .contextMenu {
            if episode.aired {
                if episode.seen {
                    Button("Log again", systemImage: "plus") { flow.log(target, in: session) }
                } else {
                    Button("Mark as seen without an entry", systemImage: "eye") { flow.setSeen(target, true, in: session) }
                }
            }
        }
    }

    /// Its entry, or a new one when it was only ticked off or not even that.
    private func comment() {
        if let own { session.editing = own; return }
        session.adding = NewEntry(card, season: season, episode: episode.n, episodeTitle: episode.title, date: episode.seen ? nil : Day.text(.now))
    }
}
