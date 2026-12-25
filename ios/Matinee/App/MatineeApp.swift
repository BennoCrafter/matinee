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

    @UIApplicationDelegateAdaptor private var orientations: Orientations

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(session)
                .fontDesign(.rounded)
            #if DEBUG
                .modifier(LinkGuard())
            #endif
        }
        .commands { Shortcuts(session: session) }
    }
}

enum AppTab { case start, lists, diary, search }

/// For a hardware keyboard. The system lists them while Command is held down.
private struct Shortcuts: Commands {
    var session: Session

    var body: some Commands {
        CommandMenu("Go to") {
            Group {
                Button("Start") { session.tab = .start }.keyboardShortcut("1")
                Button("Lists") { session.tab = .lists }.keyboardShortcut("2")
                Button("Diary") { session.tab = .diary }.keyboardShortcut("3")
                Button("Search", action: search).keyboardShortcut("f")
                Button("Find a title", action: search).keyboardShortcut("k")
                Button("Ask matinee") { session.chat.isOpen.toggle() }.keyboardShortcut("j").disabled(!session.canChat)
            }
            .disabled(session.me == nil)
        }
    }

    private func search() {
        session.tab = .search
        session.searches += 1
    }
}

struct RootView: View {
    @Environment(Session.self) private var session
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        let look = session.look, palette = look.palette
        content
            .themed(palette)
            .preferredColorScheme(look.scheme)
            .onChange(of: look) { if session.me != nil { Look.stored = look } }
            .background { palette.background.color.ignoresSafeArea() }
            .environment(\.locale, session.locale)
            .task { await session.start() }
            .onChange(of: scenePhase) { old, new in
                if old == .background, new != .background { session.revision += 1 }
            }
    }

    @ViewBuilder private var content: some View {
        switch session.phase {
        case .starting: ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
        // Whoever had a server before knows what matinee is.
        case .server: if session.server == nil { WelcomePage() } else { NavigationStack { FindServerPage() } }
        case .setup: SignInPage(creating: true).id(session.server)
        case .signIn: SignInPage(creating: false).id(session.server)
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
    @Environment(\.horizontalSizeClass) private var width

    var body: some View {
        @Bindable var session = session
        let chat = session.chat
        TabView(selection: $session.tab) {
            Tab("Start", systemImage: "house", value: .start) { StartPage() }
            Tab("Lists", systemImage: "bookmark", value: .lists) { ListsPage() }
            Tab("Diary", systemImage: "book", value: .diary) { DiaryTab() }
            Tab("Search", systemImage: "magnifyingglass", value: .search, role: .search) { SearchPage() }
        }
        .tabViewStyle(.sidebarAdaptable)
        .tabViewSearchActivation(.searchTabSelection)
        .tabBarMinimizeBehavior(.onScrollDown)
        .entrySheet(active: !chat.coversTabs)
        // A side panel in wide windows, a sheet in narrow ones.
        .inspector(isPresented: Binding { chat.isOpen && chat.isPanel } set: { if chat.isPanel { chat.isOpen = $0 } }) {
            ChatPage().inspectorColumnWidth(min: 320, ideal: 380, max: 460)
        }
        .sheet(isPresented: Binding { chat.coversTabs } set: { if !chat.isPanel { chat.isOpen = $0 } }) {
            ChatPage().entrySheet(active: chat.coversTabs)
        }
        .task(id: session.revision) { await session.loadLists() }
        .onChange(of: width, initial: true) { chat.isPanel = width == .regular }
    }
}

extension View {
    /// The details of an entry, or the form for a new one, over whatever is in front: the tabs or the chat.
    func entrySheet(active: Bool) -> some View { modifier(EntrySheetHost(active: active)) }
}

private struct EntrySheetHost: ViewModifier {
    var active: Bool
    @Environment(Session.self) private var session

    func body(content: Content) -> some View {
        content
            .sheet(item: Binding { active ? session.editing : nil } set: { session.editing = $0 }) { EntrySheet(entry: $0) }
            .sheet(item: Binding { active ? session.adding : nil } set: { session.adding = $0 }) { NewEntrySheet(new: $0) }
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
