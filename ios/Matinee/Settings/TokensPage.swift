import SwiftUI

struct TokensPage: View {
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @State private var tokens: [AccessToken]?
    @State private var naming = false
    @State private var name = ""
    @State private var fresh: NewToken?
    @State private var revoking: AccessToken?
    @State private var failure: Failure?

    var body: some View {
        List {
            Section {
                ForEach(tokens ?? []) { token in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(token.name)
                        if let date = Day.date(String(token.created.prefix(10))) {
                            Text("Created \(date, format: .dateTime.day().month(.wide).year())").font(.footnote).foregroundStyle(.muted)
                        }
                    }
                    .swipeActions { Button("Revoke", systemImage: "trash") { revoking = token }.tint(.red) }
                    .contextMenu { Button("Revoke", systemImage: "trash", role: .destructive) { revoking = token } }
                }
                Button("Create a token", systemImage: "plus") { name = "Claude"; naming = true }
            } footer: {
                Text("With a token, Claude can read your diary, log, rate and save titles. It can never delete anything.").foregroundStyle(.muted)
            }
            .listRowBackground(palette.card.color)
        }
        .modifier(ThemedForm())
        .navigationTitle("Access for Claude")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
        .alert("What is it for?", isPresented: $naming) {
            TextField("Name", text: $name)
            Button("Create") { create() }
            Button("Cancel", role: .cancel) {}
        }
        .confirmationDialog("Revoke this token?", item: $revoking, titleVisibility: .visible) { token in
            Button("Revoke \(token.name)", role: .destructive) { revoke(token) }
        } message: { _ in
            Text("Whatever uses it loses access at once.")
        }
        .failureAlert($failure)
        .sheet(item: $fresh) { NewTokenSheet(token: $0) }
    }

    private func load() async {
        do { tokens = try await session.get("tokens") } catch {
            if !error.isCancellation { failure = Failure(error) { Task { await load() } } }
        }
    }

    private func create() {
        Task {
            do {
                fresh = try await session.post("tokens", ["name": name])
                await load()
            } catch { failure = Failure(error, retry: create) }
        }
    }

    private func revoke(_ token: AccessToken) {
        Task {
            do {
                try await session.delete("tokens/\(token.id)")
                await load()
            } catch { failure = Failure(error) { revoke(token) } }
        }
    }
}

private struct NewTokenSheet: View {
    var token: NewToken
    @Environment(\.palette) private var palette
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Group {
                    Section {
                        SecretText(text: token.command)
                    } header: { Text("Command for Claude Code") }
                    Section {
                        SecretText(text: token.token)
                    } header: { Text("Token") } footer: {
                        Text("You see this only now. If you lose it, revoke it and create another one.").foregroundStyle(.muted)
                    }
                }
                .listRowBackground(palette.card.color)
            }
            .modifier(ThemedForm())
            .navigationTitle("Your new token")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Done", systemImage: "checkmark", role: .confirm) { dismiss() } }
            }
        }
        // It can't be shown again, so a stray swipe must not close it.
        .interactiveDismissDisabled()
    }
}

private struct SecretText: View {
    var text: String
    @State private var copies = 0

    var body: some View {
        Text(verbatim: text).font(.footnote.monospaced()).textSelection(.enabled)
        Button(copies > 0 ? "Copied" : "Copy", systemImage: copies > 0 ? "checkmark" : "doc.on.doc") {
            UIPasteboard.general.string = text
            copies += 1
        }
        .sensoryFeedback(.success, trigger: copies)
        ShareLink("Share", item: text)
    }
}
