import Kingfisher
import SwiftUI

@main
struct MatineeApp: App {
    @State private var session = Session()

    init() {
        // Posters belong to the pages that stay readable offline.
        ImageCache.default.diskStorage.config.expiration = .days(90)
        // SwiftUI has no way to give navigation titles the rounded font.
        func rounded(_ style: UIFont.TextStyle, _ weight: UIFont.Weight) -> [NSAttributedString.Key: Any] {
            let size = UIFont.preferredFont(forTextStyle: style).pointSize
            let font = UIFont.systemFont(ofSize: size, weight: weight)
            return [.font: UIFont(descriptor: font.fontDescriptor.withDesign(.rounded) ?? font.fontDescriptor, size: size)]
        }
        UINavigationBar.appearance().largeTitleTextAttributes = rounded(.largeTitle, .heavy)
        UINavigationBar.appearance().titleTextAttributes = rounded(.headline, .bold)
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(session)
                .fontDesign(.rounded)
            #if DEBUG
                .modifier(LinkGuard())
            #endif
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
        TabView {
            Tab("Start", systemImage: "house") { StartPage() }
            Tab("Watchlist", systemImage: "bookmark") { WatchlistPage() }
            Tab("Diary", systemImage: "book") { DiaryTab() }
            Tab("Search", systemImage: "magnifyingglass", role: .search) { SearchPage() }
        }
        .tabViewSearchActivation(.searchTabSelection)
        .tabBarMinimizeBehavior(.onScrollDown)
        .entrySheet(active: !session.chat.isOpen)
    }
}

extension View {
    /// The details of an entry, over whatever is in front: the tabs or the chat.
    func entrySheet(active: Bool) -> some View { modifier(EntrySheetHost(active: active)) }
}

private struct EntrySheetHost: ViewModifier {
    var active: Bool
    @Environment(Session.self) private var session

    func body(content: Content) -> some View {
        content
            .sheet(item: Binding { active ? session.editing : nil } set: { session.editing = $0 }) { EntrySheet(entry: $0) }
            .alert(
                "Your last changes to an entry weren't saved", item: Binding { active ? session.unsaved : nil } set: { session.unsaved = $0 }
            ) { unsaved in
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
