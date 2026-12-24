import SwiftUI

/// Makes a list, or changes one of mine.
struct ListEditor: View {
    var list: NamedList?
    /// Goes on the new list right away.
    var card: Card?
    var deleted: () -> Void = {}
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @Environment(\.dismiss) private var dismiss
    @State private var name: String
    @State private var members: Set<Int>
    @State private var everyone: Bool
    @State private var people: [Person] = []
    @State private var failure: Failure?
    @State private var busy = false
    @State private var deleting = false

    init(list: NamedList? = nil, card: Card? = nil, deleted: @escaping () -> Void = {}) {
        (self.list, self.card, self.deleted) = (list, card, deleted)
        _name = State(initialValue: list?.name ?? "")
        _members = State(initialValue: Set(list?.people.map(\.id) ?? []))
        _everyone = State(initialValue: list?.public ?? false)
    }

    var body: some View {
        let others = people.filter { $0.id != session.me?.id }
        NavigationStack {
            Form {
                Section {
                    TextField("Name", text: $name)
                } footer: {
                    if let failure { failure.text.foregroundStyle(.red) }
                }
                .listRowBackground(palette.card.color)
                if !others.isEmpty {
                    Section {
                        ForEach(others) { person in
                            Toggle(isOn: Binding { members.contains(person.id) } set: { on in
                                if on { members.insert(person.id) } else { members.remove(person.id) }
                            }) { Text(verbatim: person.name) }
                        }
                    } header: { Text("Together with").foregroundStyle(.muted) } footer: {
                        Text("They can add and remove titles too.").foregroundStyle(.muted)
                    }
                    .listRowBackground(palette.card.color)
                    Section {
                        Toggle("Show it to everyone", isOn: $everyone)
                    } footer: { Text("The others here can look at it, but not change it.").foregroundStyle(.muted) }
                    .listRowBackground(palette.card.color)
                }
                if let list {
                    Button("Delete list", role: .destructive) { if list.count > 0 { deleting = true } else { delete(list) } }
                        .foregroundStyle(.red)
                        .listRowBackground(palette.card.color)
                        .confirmationDialog("Delete this list?", isPresented: $deleting, titleVisibility: .visible) {
                            Button("Delete list", role: .destructive) { delete(list) }
                        } message: {
                            if list.people.count > 1 {
                                Text("It will be gone for everyone on it. The titles stay in your diaries.")
                            } else {
                                Text("The titles stay in your diary.")
                            }
                        }
                }
            }
            .modifier(ThemedForm())
            .navigationTitle(list == nil ? "New list" : "Edit list")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel", systemImage: "xmark", role: .cancel) { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    ConfirmButton(list == nil ? "Add" : "Save changes", action: save)
                        .disabled(busy || name.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            .task { people = (try? await session.get("users")) ?? [] }
        }
        .presentationDetents([.medium, .large])
    }

    private func save() {
        run {
            var body: [String: Any] = ["name": name, "public": everyone]
            // Without the names there was nothing to choose from: the members stay who they are.
            if !people.isEmpty { body["members"] = Array(members) }
            let saved: NamedList = try await session.post(list.map { "lists/\($0.id)" } ?? "lists", body)
            if let card { try await session.post("lists/\(saved.id)/titles", ["title": card.id, "on": true]) }
        }
    }

    private func delete(_ list: NamedList) {
        run {
            try await session.delete("lists/\(list.id)")
            deleted()
        }
    }

    private func run(_ work: @escaping () async throws -> Void) {
        busy = true
        Task {
            do {
                try await work()
                session.revision += 1
                dismiss()
            } catch { failure = Failure(error) }
            busy = false
        }
    }
}
