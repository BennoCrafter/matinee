import Kingfisher
import SwiftUI

/// The top of a title page, in the layout the person picked.
struct TitleHeader: View {
    var card: Card
    var title: Title?
    var layout: Settings.Detail
    /// The poster then stands beside the whole page, so the poster layout leaves it out here.
    var wide = false
    @Environment(Session.self) private var session
    @Environment(\.locale) private var locale
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        switch layout {
        case .poster where wide:
            VStack(alignment: .leading, spacing: 18) {
                words(.largeTitle, .leading)
                TitleActions(card: card, title: title)
            }
        case .poster:
            VStack(spacing: 18) {
                Poster(card: card, radius: 20)
                    .containerRelativeFrame(.horizontal) { width, _ in min(width * 0.62, 340) }
                    .shadow(color: .black.opacity(0.28), radius: 22, y: 12)
                words(.largeTitle, .center)
                TitleActions(card: card, title: title)
            }
            .frame(maxWidth: .infinity).padding(.horizontal, 20).padding(.top, 8)
        case .stage:
            VStack(alignment: .leading, spacing: 16) {
                picture
                VStack(alignment: .leading, spacing: 16) {
                    words(.largeTitle, .leading)
                    TitleActions(card: card, title: title)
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
                TitleActions(card: card, title: title)
            }
            .padding(.horizontal, 20).padding(.top, 4)
            .frame(maxWidth: wide ? 760 : .infinity, alignment: .leading).frame(maxWidth: .infinity)
        }
    }

    private func words(_ font: Font, _ alignment: HorizontalAlignment) -> some View {
        VStack(alignment: alignment, spacing: 6) {
            Text(card.title).font(font.weight(.heavy)).accessibilityAddTraits(.isHeader)
            Text(card.facts(locale)).font(.subheadline).foregroundStyle(.muted)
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

/// Seen and saved: the two things one does with a title.
private struct TitleActions: View {
    var card: Card
    var title: Title?
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var log = LogFlow()
    @State private var list = LogFlow()

    var body: some View {
        GlassEffectContainer(spacing: 10) {
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 10) { buttons }
                VStack(spacing: 10) { buttons }.buttonSizing(.flexible)
            }
        }
        .controlSize(.large)
        .font(.headline)
    }

    @ViewBuilder private var buttons: some View {
        if card.kind == .movie || title?.next != nil {
            Button(action: logIt) {
                Label { label } icon: {
                    Image(systemName: log.justDone ? "checkmark.circle.fill" : "checkmark")
                        .contentTransition(reduceMotion ? .opacity : .symbolEffect(.replace))
                }
                .foregroundStyle(palette.onAccent.color)
            }
            .buttonStyle(.glassProminent)
            .disabled(title == nil)
            .logDialogs(log)
        }
        Button { list.setListed(card, !card.listed, shared: false, in: session) } label: {
            Label(card.listed ? "Saved" : "Save", systemImage: card.listed ? "bookmark.fill" : "bookmark")
                .contentTransition(reduceMotion ? .opacity : .symbolEffect(.replace))
        }
        .buttonStyle(.glass)
        .accessibilityLabel(card.listed ? "Remove from my watchlist" : "Add to my watchlist")
        .logDialogs(list)
    }

    private var label: Text {
        if let next = title?.next { return Text("S\(next.season) E\(next.episode) seen") }
        return card.seen ? Text("Seen again") : Text("Seen")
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
