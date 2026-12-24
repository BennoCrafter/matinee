import Kingfisher
import SwiftUI

@main
struct MatineeApp: App {
    @State private var session = Session()

    init() {
        // Posters belong to the pages that stay readable offline.
        ImageCache.default.diskStorage.config.expiration = .days(90)
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(session)
                .fontDesign(.rounded)
        }
    }
}

struct RootView: View {
    @Environment(Session.self) private var session
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        let palette = Palette(hex: session.me?.settings.theme.color)
        content
            .themed(palette)
            .background(palette.background.color, ignoresSafeAreaEdges: .all)
            .environment(\.locale, session.locale)
            .task { await session.start() }
            .onChange(of: scenePhase) { old, new in
                if old == .background, new != .background { session.revision += 1 }
            }
    }

    @ViewBuilder private var content: some View {
        switch session.phase {
        case .starting: ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
        case .server: ServerPage()
        case .setup: SignInPage(creating: true)
        case .signIn: SignInPage(creating: false)
        case .ready: Tabs()
        case .failed(let error): UnreachablePage(error: error)
        }
    }
}

extension Session {
    /// The person's language, with the region of the phone for dates and numbers.
    var locale: Locale {
        guard let lang = me?.settings.lang else { return .current }
        var parts = Locale.Components(locale: .current)
        parts.languageComponents = .init(identifier: lang)
        return Locale(components: parts)
    }
}

private struct Tabs: View {
    @Environment(Session.self) private var session

    var body: some View {
        @Bindable var session = session
        TabView {
            Tab("Start", systemImage: "house") { StartPage() }
            Tab("Watchlist", systemImage: "bookmark") { WatchlistPage() }
            Tab("Diary", systemImage: "book") { DiaryTab() }
            Tab("Search", systemImage: "magnifyingglass", role: .search) { SearchPage() }
        }
        .tabViewSearchActivation(.searchTabSelection)
        .tabBarMinimizeBehavior(.onScrollDown)
        .sheet(item: $session.editing) { EntrySheet(entry: $0) }
        .alert("Your last changes to an entry weren't saved", item: $session.unsaved) { unsaved in
            Button("Try again") { retry(unsaved) }
            Button("Discard", role: .destructive) {}
        } message: { Failure($0.error).text }
    }

    private func retry(_ unsaved: Session.Unsaved) {
        Task {
            do {
                try await session.post("entries/\(unsaved.id)", unsaved.draft.body)
                session.revision += 1
            } catch {
                session.unsaved = .init(id: unsaved.id, draft: unsaved.draft, error: error)
            }
        }
    }
}
