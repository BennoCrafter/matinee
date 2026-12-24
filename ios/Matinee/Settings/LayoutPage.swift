import SwiftUI

/// Picks the layout of title pages from small pictures of the real page.
struct LayoutPage: View {
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var title: Title?
    @State private var artwork: Artwork?
    @State private var searched = false

    var body: some View {
        Form {
            Section {
                choice(.poster, "Large poster", "The poster in the middle, where to watch right below.")
                choice(.stage, "Stage", "A wide picture on top, then what it is about.")
                choice(.compact, "Compact", "A small poster beside the title, more on one screen.")
            } footer: {
                Text("This is how the page of a film or show looks.").foregroundStyle(.muted)
            }
            .listRowBackground(palette.card.color)
        }
        .modifier(ThemedForm())
        .navigationTitle("Title page")
        .task { await findTitle() }
    }

    private func choice(_ layout: Settings.Detail, _ name: LocalizedStringKey, _ text: LocalizedStringKey) -> some View {
        let on = (session.me?.settings.detail ?? .poster) == layout
        let row = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 14)) : AnyLayout(HStackLayout(spacing: 18))
        return Button { session.save { $0.detail = layout } } label: {
            row {
                PageMiniature(layout: layout, title: title ?? (searched ? .example : nil), artwork: artwork)
                    .overlay { RoundedRectangle(cornerRadius: 18).strokeBorder(on ? palette.accent.color : palette.line.color, lineWidth: on ? 3 : 1) }
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 6) {
                        Text(name).font(.headline)
                        if on { Image(systemName: "checkmark.circle.fill").foregroundStyle(palette.accent.color).accessibilityHidden(true) }
                    }
                    Text(text).font(.subheadline).foregroundStyle(.muted)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(.vertical, 8).contentShape(.rect)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text(name)).accessibilityHint(Text(text))
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    /// One of the person's own titles that has both pictures.
    private func findTitle() async {
        defer { searched = true }
        let home: Home?
        if let known: Home = session.cached("home") { home = known } else { home = try? await session.get("home") }
        let cards = (home.map { $0.next.map(\.title) + $0.tonight.map(\.title) + $0.recent.map(\.title) } ?? []).filter { $0.poster != nil }
        for card in cards.prefix(4) {
            guard let found: Title = try? await session.get("titles/\(card.id)") else { continue }
            if title == nil || found.backdrop != nil {
                artwork = await Artwork.load(session.image(card.poster, .w185))
                title = found
            }
            if found.backdrop != nil { return }
        }
    }
}

/// The real page, only smaller, so that it never tells something else than the page itself.
private struct PageMiniature: View {
    var layout: Settings.Detail
    var title: Title?
    var artwork: Artwork?
    @Environment(\.palette) private var appPalette

    private static let page = CGSize(width: 390, height: 760)
    private static let scale = 0.36

    var body: some View {
        let palette = artwork?.palette ?? appPalette
        ZStack {
            if let title {
                ScrollView { TitleContent(card: title.card, title: title, layout: layout, brief: true) }
                    .scrollDisabled(true)
            }
        }
        .frame(width: Self.page.width, height: Self.page.height)
        .background(palette.background.color)
        .themed(palette)
        .dynamicTypeSize(.large)
        .scaleEffect(Self.scale)
        .frame(width: Self.page.width * Self.scale, height: Self.page.height * Self.scale)
        .clipShape(.rect(cornerRadius: 18))
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

private extension Title {
    /// For a diary that is still empty.
    static let example = Title(
        card: Card(id: "", kind: .movie, title: "matinee", year: 2026, poster: nil, runtime: 104, genres: [], watch: nil, listed: false, shared: false, seen: false),
        original: "", tagline: "", overview: String(repeating: "– ", count: 90), backdrop: nil, cast: [], rating: nil, seasons: [], next: nil,
        offers: [Offer(source: "", label: "…", url: "about:blank", logo: nil, mine: true, type: .stream)], entries: [])
}
