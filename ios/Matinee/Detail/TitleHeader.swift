import Kingfisher
import SwiftUI

/// The top of a title page, in the layout the person picked.
struct TitleHeader: View {
    var card: Card
    var title: Title?
    var layout: Settings.Detail
    /// The poster then stands beside the whole page, so the poster layout leaves it out here.
    var wide = false
    var play: (Title.Trailer) -> Void
    @Environment(Session.self) private var session
    @Environment(\.locale) private var locale
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        switch layout {
        case .poster where wide:
            VStack(alignment: .leading, spacing: 18) {
                words(.largeTitle, .leading)
                TitleActions(card: card, title: title, play: play)
            }
        case .poster:
            VStack(spacing: 18) {
                Poster(card: card, radius: 20)
                    .containerRelativeFrame(.horizontal) { width, _ in min(width * 0.62, 340) }
                    .shadow(color: .black.opacity(0.28), radius: 22, y: 12)
                words(.largeTitle, .center)
                TitleActions(card: card, title: title, play: play)
            }
            .frame(maxWidth: .infinity).padding(.horizontal, 20).padding(.top, 8)
        case .stage:
            VStack(alignment: .leading, spacing: 16) {
                picture
                VStack(alignment: .leading, spacing: 16) {
                    words(.largeTitle, .leading)
                    TitleActions(card: card, title: title, play: play)
                }
                .padding(.horizontal, 20).padding(.top, -28)
                .frame(maxWidth: wide ? 760 : .infinity, alignment: .leading).frame(maxWidth: .infinity)
            }
        case .compact:
            let row = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 14)) : AnyLayout(HStackLayout(alignment: .top, spacing: 16))
            VStack(alignment: .leading, spacing: 16) {
                row {
                    Poster(card: card, radius: 12).frame(width: wide ? 170 : 112).shadow(color: .black.opacity(0.2), radius: 10, y: 5)
                    words(.title, .leading)
                }
                TitleActions(card: card, title: title, play: play)
            }
            .padding(.horizontal, 20).padding(.top, 4)
            .frame(maxWidth: wide ? 760 : .infinity, alignment: .leading).frame(maxWidth: .infinity)
        }
    }

    private func words(_ font: Font, _ alignment: HorizontalAlignment) -> some View {
        VStack(alignment: alignment, spacing: 6) {
            Text(card.title).font(font.weight(.heavy)).accessibilityAddTraits(.isHeader)
            Text(card.facts(locale)).font(.subheadline).foregroundStyle(.muted)
            SeenLine(card: card, title: title)
        }
        .multilineTextAlignment(alignment == .center ? .center : .leading)
    }

    /// Full width up to the edge of the screen, melting into the background so that no text sits on the picture.
    private var picture: some View {
        let path = title?.backdrop ?? card.poster
        return Color.clear
            .containerRelativeFrame(.vertical) { height, _ in height * 0.46 }
            .overlay {
                KFImage(session.image(path, title?.backdrop == nil ? .w500 : .w1280)).fade(duration: 0.3).resizable().scaledToFill()
            }
            .clipped()
            .mask { LinearGradient(stops: [.init(color: .black, location: 0.5), .init(color: .clear, location: 0.94)], startPoint: .top, endPoint: .bottom) }
            .accessibilityHidden(true)
    }
}

/// What is, never something to tap: whether, when and how often this was seen.
private struct SeenLine: View {
    var card: Card
    var title: Title?
    @Environment(\.locale) private var locale

    var body: some View {
        if let text {
            HStack(spacing: 8) {
                Label { text } icon: { Image(systemName: "checkmark.circle.fill") }.labelIconToTitleSpacing(5)
                if let rating { RatingLabel(rating: rating) }
            }
            .font(.subheadline.weight(.medium)).foregroundStyle(.muted)
            .padding(.top, 2)
            .accessibilityElement(children: .combine)
            .accessibilityIdentifier("seen")
        }
    }

    private var rating: Int? { card.kind == .tv ? title?.rating : title?.entries.first { $0.rating != nil }?.rating }

    private var text: Text? {
        guard card.seen else {
            let seasons = (title?.seasons ?? []).filter { $0.n > 0 }
            let (seen, aired) = (seasons.reduce(0) { $0 + $1.seen }, seasons.reduce(0) { $0 + $1.aired })
            if seen > 0 { return Text("\(seen) of \(aired) episodes seen") }
            // Without episodes, all that is known is an entry for a season.
            guard let entry = title?.entries.first, let part = entry.part else { return nil }
            return Text("\(part) · \(seenOn(entry))")
        }
        let entries = title?.entries ?? []
        guard let newest = entries.first else { return Text("Seen") }
        let date = seenOn(newest)
        if newest.episode == nil, let part = newest.part { return Text("\(part) · \(date)") }
        // A show has one entry per episode, their number says nothing about how often.
        return card.kind == .movie && entries.count > 1 ? Text("\(date) · \(Text("\(entries.count) times"))") : date
    }

    private func seenOn(_ entry: Entry) -> Text {
        guard let day = entry.date.flatMap(Day.date) else { return Text("Seen") }
        return Text("Seen on \(day.formatted(.dateTime.day().month(.abbreviated).year().locale(locale)))")
    }
}

/// Logging and saving: the two things one does with a title.
private struct TitleActions: View {
    var card: Card
    var title: Title?
    var play: (Title.Trailer) -> Void
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var log = LogFlow()
    @State private var list = LogFlow()
    @State private var making = false

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 10) { logButton; others }
            VStack(spacing: 10) { HStack(spacing: 10) { logButton }; HStack(spacing: 10) { others } }.buttonSizing(.flexible)
            VStack(spacing: 10) { HStack(spacing: 10) { logButton }; others }.buttonSizing(.flexible)
        }
        .controlSize(.large)
        .font(.headline)
        // The flexible buttons share a row evenly, which can be tight for the longer word.
        .lineLimit(typeSize.isAccessibilitySize ? nil : 1).minimumScaleFactor(0.7)
    }

    @ViewBuilder private var logButton: some View {
        if card.kind == .movie || title?.next != nil {
            Button(action: logIt) {
                Label { label } icon: {
                    Image(systemName: log.justDone ? "checkmark" : "plus")
                        .contentTransition(reduceMotion ? .opacity : .symbolEffect(.replace))
                }
                .foregroundStyle(card.seen ? palette.text.color : palette.onAccent.color)
            }
            .modifier(MainAction(prominent: !card.seen))
            .disabled(title == nil)
            .logDialogs(log)
        } else if canLogWhole {
            Button("Log the whole show", systemImage: "plus", action: logWhole).buttonStyle(.glass).logDialogs(log)
        }
        if title?.next != nil, canLogWhole {
            Menu("More to log", systemImage: "chevron.down") {
                Button("Log the whole show", systemImage: "plus", action: logWhole)
            }
            .labelStyle(.iconOnly).buttonStyle(.glass).buttonBorderShape(.circle).buttonSizing(.fitted)
        }
    }

    private var canLogWhole: Bool { title?.seasons.contains { $0.n > 0 && $0.aired > 0 } == true }

    private func logWhole() { log.logWhole(card, of: title?.seasons ?? [], in: session) }

    @ViewBuilder private var others: some View {
        Button { list.setListed(card, !card.listed, in: session) } label: {
            Label(card.listed ? "Saved" : "Save", systemImage: card.listed ? "bookmark.fill" : "bookmark")
                .contentTransition(reduceMotion ? .opacity : .symbolEffect(.replace))
        }
        .buttonStyle(.glass)
        .accessibilityLabel(card.listed ? "Remove from my watchlist" : "Add to my watchlist")
        .logDialogs(list)
        Menu {
            ListToggles(card: card, flow: list)
            Divider()
            Button("New list", systemImage: "plus") { making = true }
        } label: {
            Label("Lists", systemImage: card.lists.isEmpty ? "list.bullet" : "checkmark")
        }
        .menuActionDismissBehavior(.disabled)
        .labelStyle(.iconOnly).buttonStyle(.glass).buttonBorderShape(.circle).buttonSizing(.fitted)
        .sheet(isPresented: $making) { ListEditor(card: card) }
        if let found = title?.trailer, found.embed != nil {
            Button("Trailer", systemImage: "play.fill") { play(found) }.buttonStyle(.glass)
        }
    }

    private var label: Text {
        if let next = title?.next { return Text("Log S\(next.season) E\(next.episode)") }
        return card.seen ? Text("Log again") : Text("Log")
    }

    private func logIt() {
        guard let title else { return }
        if let next = title.next {
            log.log(
                .init(card: card, season: next.season, episode: next.episode),
                earlierUnseen: hasEarlierUnseen(season: next.season, episode: next.episode, seasons: title.seasons, episodes: nil),
                in: session)
        } else {
            log.log(.init(card: card), in: session)
        }
    }
}

private struct MainAction: ViewModifier {
    var prominent: Bool

    func body(content: Content) -> some View {
        if prominent { content.buttonStyle(.glassProminent) } else { content.buttonStyle(.glass) }
    }
}
