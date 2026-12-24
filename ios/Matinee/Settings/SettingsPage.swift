import SwiftUI

struct SettingsPage: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        @Bindable var session = session
        NavigationStack {
            SettingsForm("Settings") {
                Section("You") {
                    row("Appearance", "paintpalette") { AppearancePage() }
                    row("Diary and moods", "book") { DiarySettingsPage() }
                    row("Streaming", "play.rectangle") { StreamingPage() }
                    row("Chat and suggestions", "bubble.left.and.text.bubble.right") { ChatSettingsPage() }
                    row("Notifications", "bell") { NotificationsPage() }
                    row("Account", "person.crop.circle") { AccountPage(close: { dismiss() }) }
                }
                if session.me?.admin == true {
                    Section("Household") {
                        row("People", "person.2") { PeoplePage() }
                        row("Language model", "sparkles") { LanguageModelPage() }
                        row("Plugins", "puzzlepiece.extension") { PluginsPage() }
                    }
                }
                Section("Data") {
                    row("Import from Letterboxd", "square.and.arrow.down") { ImportPage() }
                    row("Access for Claude", "key") { TokensPage() }
                }
                about
            }
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { ConfirmButton("Done") { dismiss() } }
            }
            .task { await session.loadMeta() }
        }
        .failureAlert($session.settingsFailure)
    }

    private func row(_ title: LocalizedStringKey, _ symbol: String, @ViewBuilder page: @escaping () -> some View) -> some View {
        NavigationLink(destination: page) { Label(title, systemImage: symbol) }
    }

    private var about: some View {
        Section {
            LabeledContent("Version") {
                Text(verbatim: Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "")
            }
            Link(destination: URL(string: "https://matinee.bennowo.de")!) {
                LabeledContent("Website") { Text(verbatim: "matinee.bennowo.de") }
            }
            Link(destination: URL(string: "https://github.com/BennoCrafter")!) {
                LabeledContent("Made by") { Text(verbatim: "BennoCrafter") }
            }
        } header: {
            Text("About")
        } footer: {
            VStack(alignment: .leading, spacing: 8) {
                Text("Data and images: TMDB. Streaming: JustWatch.").foregroundStyle(.muted)
                Text("This product uses the TMDB API but is not endorsed or certified by TMDB.").foregroundStyle(.muted)
            }
        }
    }
}

/// A page of settings in the theme's colours.
struct SettingsForm<Content: View>: View {
    var title: LocalizedStringKey
    var content: Content
    @Environment(\.palette) private var palette

    init(_ title: LocalizedStringKey, @ViewBuilder content: () -> Content) { (self.title, self.content) = (title, content()) }

    var body: some View {
        Form { Group { content }.listRowBackground(palette.card.color) }
            .modifier(ThemedForm())
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
    }
}
