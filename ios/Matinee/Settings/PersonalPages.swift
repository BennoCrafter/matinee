import SwiftUI

struct AppearancePage: View {
    @Environment(Session.self) private var session

    var body: some View {
        SettingsForm("Appearance") {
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
            Picker("Language", selection: session.setting(\.lang, or: "en")) {
                Text(verbatim: "English").tag("en")
                Text(verbatim: "Deutsch").tag("de")
            }
        }
    }

    private var theme: Text {
        let theme = session.me?.settings.theme
        if let name = theme?.name { return Text(verbatim: session.meta?.themes.first { $0.name == name }?.label ?? name) }
        return theme?.color == nil ? Text(verbatim: "matinee") : Text("Own colour")
    }
}

struct DiarySettingsPage: View {
    @Environment(Session.self) private var session

    var body: some View {
        SettingsForm("Diary") {
            Section {
                Picker("Ratings", selection: session.setting(\.scale, or: .stars)) {
                    Text("Half stars").tag(Settings.Scale.stars)
                    Text("1 to 10").tag(Settings.Scale.ten)
                }
                NavigationLink { MoodsPage() } label: {
                    LabeledContent("Moods") { Text(session.me?.settings.moods.prefix(4).map(\.emoji).joined() ?? "") }
                }
            }
            Section {
                Toggle("Others may read my diary", isOn: session.setting(\.public, or: false))
            } footer: {
                Text("Everyone in your household, never anyone outside.").foregroundStyle(.muted)
            }
            Section { NavigationLink("Import from Letterboxd") { ImportPage() } }
        }
    }
}

struct StreamingPage: View {
    @Environment(Session.self) private var session

    var body: some View {
        SettingsForm("Streaming") {
            Section {
                NavigationLink { ServicesPage() } label: {
                    LabeledContent("Streaming services") { Text(session.me?.settings.services.count ?? 0, format: .number) }
                }
                NavigationLink("Where to look first") { SourcesPage() }
            }
            JellyfinSection()
        }
    }
}

struct NotificationsPage: View {
    @Environment(Session.self) private var session

    var body: some View {
        let off = session.meta?.notifier != true
        SettingsForm("Notifications") {
            Section {
                Group {
                    Toggle("A new episode is out", isOn: session.setting(\.notify.episode, or: false))
                    Toggle("A new season is announced", isOn: session.setting(\.notify.season, or: false))
                    Toggle("Something from Jellyfin has no rating", isOn: session.setting(\.notify.rating, or: false))
                }
                .disabled(off)
            } footer: {
                if off { Text("Your server has no way to send notifications yet. An admin can set one up under Plugins.").foregroundStyle(.muted) }
            }
        }
    }
}

struct AccountPage: View {
    /// Closes all of the settings.
    var close: () -> Void
    @Environment(Session.self) private var session
    @State private var leaving: Leaving?

    private enum Leaving { case signOut, changeServer }

    var body: some View {
        SettingsForm("Account") {
            Section {
                LabeledContent("Name") { Text(verbatim: session.me?.name ?? "") }
                NavigationLink("Change password") { PasswordPage() }
            }
            Section {
                Button { leaving = .changeServer } label: {
                    LabeledContent("Server") { Text(verbatim: session.server?.absoluteString ?? "") }
                }
                .buttonStyle(.plain)
                .confirmationDialog("Use another server?", isPresented: asking(.changeServer), titleVisibility: .visible) {
                    Button("Sign out and change it", role: .destructive) { leave(changeServer: true) }
                } message: { Text("Your diary stays on this server.") }
                Button("Sign out", role: .destructive) { leaving = .signOut }
                    .foregroundStyle(.red)
                    .confirmationDialog("Sign out on this device?", isPresented: asking(.signOut), titleVisibility: .visible) {
                        Button("Sign out", role: .destructive) { leave(changeServer: false) }
                    }
            }
        }
    }

    private func asking(_ what: Leaving) -> Binding<Bool> {
        Binding { leaving == what } set: { if !$0, leaving == what { leaving = nil } }
    }

    private func leave(changeServer: Bool) {
        close()
        Task { await session.signOut(changeServer: changeServer) }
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
            ConfirmButton("Save changes", action: save).disabled(busy || old.isEmpty || new.count < 8)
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
