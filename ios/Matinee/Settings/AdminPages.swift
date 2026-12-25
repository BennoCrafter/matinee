import SwiftUI

struct PluginsPage: View {
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @State private var plugins: [Plugin]?
    @State private var failure: Failure?

    var body: some View {
        List {
            if let plugins {
                ForEach(plugins.filter { $0.ref != "service.llm" }) { plugin in
                    NavigationLink { PluginPage(plugin: plugin) { self.plugins = $0 } } label: {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(LocalizedStringKey(plugin.label))
                            Group {
                                if plugin.enabled { Text(LocalizedStringKey(plugin.description)) } else { Text("Switched off") }
                            }
                            .font(.footnote).foregroundStyle(.muted)
                        }
                    }
                    .listRowBackground(palette.card.color)
                }
            } else {
                LoadingOrFailed(failure: failure).listRowBackground(Color.clear)
            }
        }
        .modifier(ThemedForm())
        .navigationTitle("Plugins")
        .task { await load() }
    }

    private func load() async {
        do { plugins = try await session.get("plugins") } catch {
            if !error.isCancellation { failure = Failure(error) { Task { await load() } } }
        }
    }
}

private struct PluginPage: View {
    var plugin: Plugin
    var saved: ([Plugin]) -> Void
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @Environment(\.dismiss) private var dismiss
    @State private var enabled: Bool
    @State private var values: [String: String] = [:]
    @State private var answer: String?
    @State private var problem: Failure?
    @State private var failure: Failure?
    @State private var testing = false

    init(plugin: Plugin, saved: @escaping ([Plugin]) -> Void) {
        self.plugin = plugin
        self.saved = saved
        _enabled = State(initialValue: plugin.enabled)
    }

    var body: some View {
        Form {
            Group {
                Section {
                    if plugin.switchable { Toggle("Switched on", isOn: $enabled) }
                } footer: { Text(LocalizedStringKey(plugin.description)).foregroundStyle(.muted) }
                ForEach(plugin.options) { option in
                    Section {
                        field(option)
                    } header: { Text(LocalizedStringKey(option.label)) } footer: { Text(LocalizedStringKey(option.hint)).foregroundStyle(.muted) }
                }
                if !plugin.options.isEmpty {
                    Section {
                        Button("Test it", systemImage: "bolt", action: test).disabled(testing)
                    } footer: {
                        if let problem { problem.text.foregroundStyle(.red) } else if let answer { serverText(answer).foregroundStyle(.muted) }
                    }
                }
            }
            .listRowBackground(palette.card.color)
        }
        .modifier(ThemedForm())
        .navigationTitle(Text(LocalizedStringKey(plugin.label)))
        .toolbar {
            ConfirmButton("Save changes", action: save).disabled(values.isEmpty && enabled == plugin.enabled)
        }
        .failureAlert($failure)
    }

    @ViewBuilder private func field(_ option: Plugin.Option) -> some View {
        let value = Binding { values[option.key] ?? option.value } set: { values[option.key] = $0 }
        if option.secret {
            SecureField(LocalizedStringKey(option.label), text: value, prompt: option.set ? Text("Stored") : Text("Not set"))
        } else {
            TextField(LocalizedStringKey(option.label), text: value, prompt: Text("Not set"))
                .textInputAutocapitalization(.never).autocorrectionDisabled()
        }
    }

    private func test() {
        testing = true
        Task {
            do {
                let result: [String: String] = try await session.post("plugins/test", ["ref": plugin.ref, "options": values])
                answer = result["text"]
                problem = nil
            } catch { problem = Failure(error) }
            testing = false
        }
    }

    private func save() {
        Task {
            do {
                var body: [String: Any] = ["ref": plugin.ref, "options": values]
                if plugin.switchable { body["enabled"] = enabled }
                saved(try await session.post("plugins", body))
                await session.loadMeta()
                session.revision += 1
                dismiss()
            } catch { failure = Failure(error, retry: save) }
        }
    }
}

struct PeoplePage: View {
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @State private var people: [Person] = []
    @State private var adding = false
    @State private var deleting: Person?
    @State private var failure: Failure?

    var body: some View {
        List {
            Section {
                ForEach(people) { person in
                    let mine = person.id == session.me?.id
                    LabeledContent { if person.admin { Text("Admin") } } label: {
                        HStack(spacing: 12) {
                            Avatar(id: person.id, name: person.name, picture: person.picture)
                            Text(verbatim: person.name)
                        }
                    }
                        .swipeActions { if !mine { Button("Delete", systemImage: "trash") { deleting = person }.tint(.red) } }
                        .contextMenu { if !mine { Button("Delete", systemImage: "trash", role: .destructive) { deleting = person } } }
                }
                Button("Add a person", systemImage: "plus") { adding = true }
            } footer: { Text("Everyone has their own diary, watchlist and settings.").foregroundStyle(.muted) }
            .listRowBackground(palette.card.color)
        }
        .modifier(ThemedForm())
        .navigationTitle("People")
        .task { await load() }
        .confirmationDialog("Delete this person?", item: $deleting, titleVisibility: .visible) { person in
            Button("Delete \(person.name) and their diary", role: .destructive) { delete(person) }
        } message: { _ in Text("This can't be undone.") }
        .failureAlert($failure)
        .sheet(isPresented: $adding) { NewPersonSheet { Task { await load() } } }
    }

    private func load() async {
        do { people = try await session.get("users") } catch {
            if !error.isCancellation { failure = Failure(error) { Task { await load() } } }
        }
    }

    private func delete(_ person: Person) {
        Task {
            do {
                try await session.delete("users/\(person.id)")
                await load()
            } catch { failure = Failure(error) { delete(person) } }
        }
    }
}

private struct NewPersonSheet: View {
    var added: () -> Void
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var password = ""
    @State private var failure: Failure?
    @State private var busy = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Name", text: $name).autocorrectionDisabled()
                    SecureField("Password", text: $password).textContentType(.newPassword)
                } footer: {
                    if let failure { failure.text.foregroundStyle(.red) } else { Text("At least 8 characters. They can change it later.").foregroundStyle(.muted) }
                }
                .listRowBackground(palette.card.color)
            }
            .modifier(ThemedForm())
            .navigationTitle("Add a person")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel", systemImage: "xmark", role: .cancel) { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    ConfirmButton("Add", action: add).disabled(busy || name.isEmpty || password.count < 8)
                }
            }
        }
        .presentationDetents([.medium, .large])
    }

    private func add() {
        busy = true
        Task {
            do {
                try await session.post("users", ["name": name, "password": password])
                added()
                dismiss()
            } catch { failure = Failure(error) }
            busy = false
        }
    }
}
