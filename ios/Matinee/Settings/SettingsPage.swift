import SwiftUI

struct SettingsPage: View {
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @Environment(\.dismiss) private var dismiss
    @State private var leaving: Leaving?

    private enum Leaving { case signOut, changeServer }

    var body: some View {
        @Bindable var session = session
        NavigationStack {
            Form {
                Group {
                    Section {
                        Toggle("Others may read my diary", isOn: session.setting(\.public, or: false))
                    } header: {
                        Text(session.me?.name ?? "")
                    } footer: {
                        Text("Everyone in your household, never anyone outside.").foregroundStyle(.muted)
                    }
                    watching
                    languageModel
                    look
                    jellyfinAndNotifications
                    Section {
                        NavigationLink("Import from Letterboxd") { ImportPage() }
                        NavigationLink("Access for Claude") { TokensPage() }
                    }
                    if session.me?.admin == true {
                        Section("Administration") {
                            NavigationLink("Plugins") { PluginsPage() }
                            NavigationLink("People") { PeoplePage() }
                        }
                    }
                    account
                    about
                }
                .listRowBackground(palette.card.color)
            }
            .modifier(ThemedForm())
            .navigationTitle("Settings")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Done", systemImage: "checkmark", role: .confirm) { dismiss() } }
            }
            .task { await session.loadMeta() }
        }
        .failureAlert($session.settingsFailure)
    }

    private var watching: some View {
        Section("Watching") {
            NavigationLink { ServicesPage() } label: {
                LabeledContent("Streaming services") { Text(session.me?.settings.services.count ?? 0, format: .number) }
            }
            NavigationLink("Where to look first") { SourcesPage() }
        }
    }

    private var languageModel: some View {
        let llm = session.meta?.llm == true
        return Section {
            Toggle("Pick for tonight", isOn: Binding { llm && session.me?.settings.ai != false } set: { on in session.save { $0.ai = on } })
                .disabled(!llm)
            NavigationLink { ChatSettingsPage() } label: { LabeledContent("Chat") { session.canChat ? Text("On") : Text("Off") } }
        } header: {
            Text("Language model")
        } footer: {
            if llm { Text("For tonight it gets titles, ratings and moods, never notes or names.").foregroundStyle(.muted) }
            else { Text("Your server has none yet. An admin can set one up under Plugins.").foregroundStyle(.muted) }
        }
    }

    private var look: some View {
        Section("Look") {
            NavigationLink { ThemePage() } label: { LabeledContent("Theme") { theme } }
            NavigationLink { LayoutPage() } label: {
                LabeledContent("Title page") {
                    switch session.me?.settings.detail ?? .poster {
                    case .poster: Text("Large poster")
                    case .stage: Text("Stage")
                    case .compact: Text("Compact")
                    }
                }
            }
            Picker("Ratings", selection: session.setting(\.scale, or: .stars)) {
                Text("Half stars").tag(Settings.Scale.stars)
                Text("1 to 10").tag(Settings.Scale.ten)
            }
            NavigationLink { MoodsPage() } label: {
                LabeledContent("Moods") { Text(session.me?.settings.moods.prefix(4).map(\.emoji).joined() ?? "") }
            }
            Picker("Language", selection: session.setting(\.lang, or: "en")) {
                Text(verbatim: "English").tag("en")
                Text(verbatim: "Deutsch").tag("de")
            }
        }
    }

    private var theme: Text {
        let theme = session.me?.settings.theme
        if let name = theme?.name { return Text(verbatim: session.meta?.themes?.first { $0.name == name }?.label ?? name) }
        return theme?.color == nil ? Text(verbatim: "matinee") : Text("Own colour")
    }

    @ViewBuilder private var jellyfinAndNotifications: some View {
        JellyfinSection()
        let off = session.meta?.notifier != true
        Section {
            Group {
                Toggle("A new episode is out", isOn: session.setting(\.notify.episode, or: false))
                Toggle("A new season is announced", isOn: session.setting(\.notify.season, or: false))
                Toggle("Something from Jellyfin has no rating", isOn: session.setting(\.notify.rating, or: false))
            }
            .disabled(off)
        } header: {
            Text("Notifications")
        } footer: {
            if off { Text("Your server has no way to send notifications yet. An admin can set one up under Plugins.").foregroundStyle(.muted) }
        }
    }

    private var account: some View {
        Section("Account") {
            NavigationLink("Change password") { PasswordPage() }
            Button { leaving = .changeServer } label: {
                LabeledContent("Server") { Text(verbatim: session.server?.absoluteString ?? "") }
            }
            .buttonStyle(.plain)
            .confirmationDialog("Use another server?", isPresented: asking(.changeServer), titleVisibility: .visible) {
                Button("Sign out and change it", role: .destructive) { leave(changeServer: true) }
            } message: { Text("Your diary stays on this server.") }
            Button("Sign out", role: .destructive) { leaving = .signOut }
                .foregroundStyle(.red)
                .confirmationDialog("Sign out on this phone?", isPresented: asking(.signOut), titleVisibility: .visible) {
                    Button("Sign out", role: .destructive) { leave(changeServer: false) }
                }
        }
    }

    private func asking(_ what: Leaving) -> Binding<Bool> {
        Binding { leaving == what } set: { if !$0, leaving == what { leaving = nil } }
    }

    private func leave(changeServer: Bool) {
        dismiss()
        Task { await session.signOut(changeServer: changeServer) }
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

private struct JellyfinSection: View {
    @Environment(Session.self) private var session
    @State private var accounts: [JellyfinAccount]?

    var body: some View {
        let chosen = session.me?.settings.jellyfin
        Section {
            if accounts?.isEmpty == false || chosen != nil {
                Picker("Account", selection: session.setting(\.jellyfin, or: nil)) {
                    Text("None").tag(String?.none)
                    ForEach(accounts ?? []) { Text($0.name).tag(Optional($0.id)) }
                    if let chosen, accounts?.contains(where: { $0.id == chosen }) != true { Text(verbatim: "…").tag(Optional(chosen)) }
                }
            } else {
                LabeledContent("Account") { if accounts == nil { ProgressView() } else { Text("None available") } }
            }
        } header: {
            Text(verbatim: "Jellyfin")
        } footer: {
            if accounts?.isEmpty == true, chosen == nil {
                Text("Jellyfin isn't set up on your server, or all its accounts are taken.").foregroundStyle(.muted)
            } else {
                Text("What you finish watching there is logged by itself.").foregroundStyle(.muted)
            }
        }
        .task { accounts = (try? await session.get("jellyfin/accounts")) ?? [] }
    }
}

private struct PasswordPage: View {
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @Environment(\.dismiss) private var dismiss
    @State private var old = ""
    @State private var new = ""
    @State private var failure: Failure?
    @State private var busy = false

    var body: some View {
        Form {
            Section {
                SecureField("Old password", text: $old).textContentType(.password)
                SecureField("New password", text: $new).textContentType(.newPassword)
            } footer: {
                if let failure { failure.text.foregroundStyle(.red) } else {
                    Text("At least 8 characters. Your other devices have to sign in again.").foregroundStyle(.muted)
                }
            }
            .listRowBackground(palette.card.color)
        }
        .modifier(ThemedForm())
        .navigationTitle("Change password")
        .toolbar {
            Button("Save changes", systemImage: "checkmark", role: .confirm, action: save).disabled(busy || old.isEmpty || new.count < 8)
        }
    }

    private func save() {
        busy = true
        Task {
            do {
                try await session.post("me/password", ["old": old, "new": new])
                dismiss()
            } catch { failure = Failure(error) }
            busy = false
        }
    }
}
