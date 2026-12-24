import SwiftUI

struct MoodsPage: View {
    private struct Row: Identifiable, Equatable {
        let id = UUID()
        var emoji = ""
        var label = ""
    }

    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @Environment(\.locale) private var locale
    @State private var rows: [Row] = []
    @State private var before: [Row] = []

    var body: some View {
        List {
            Section {
                ForEach($rows) { $row in
                    HStack(spacing: 12) {
                        TextField("Emoji", text: $row.emoji, prompt: Text(verbatim: "🙂")).font(.title).frame(width: 52)
                            .onChange(of: row.emoji) { _, new in
                                if let last = new.last, new.count > 1 { row.emoji = String(last) }
                            }
                        TextField("Word", text: $row.label)
                    }
                }
                .onDelete { rows.remove(atOffsets: $0) }
                .onMove { rows.move(fromOffsets: $0, toOffset: $1) }
                if rows.count < 24 {
                    Button("Add a mood", systemImage: "plus") { withAnimation { rows.append(Row()) } }
                }
            } footer: {
                if let problem { problem.foregroundStyle(.red) } else {
                    Text("The moods you can pick after watching. Entries keep the ones they have.").foregroundStyle(.muted)
                }
            }
            .listRowBackground(palette.card.color)
        }
        .modifier(ThemedForm())
        .navigationTitle("Moods")
        .toolbar { EditButton() }
        .onAppear {
            guard rows.isEmpty else { return }
            rows = (session.me?.settings.moods ?? []).map { Row(emoji: $0.emoji, label: localized($0.label, locale)) }
            before = rows
        }
        .onDisappear {
            guard rows != before, problem == nil else { return }
            let moods = filled.map { Settings.Mood(emoji: $0.emoji, label: $0.label.trimmingCharacters(in: .whitespaces)) }
            session.save { $0.moods = moods }
        }
    }

    private var filled: [Row] { rows.filter { !$0.emoji.trimmingCharacters(in: .whitespaces).isEmpty } }

    private var problem: Text? {
        if filled.isEmpty { return Text("Keep at least one mood. Without one, your old set stays.") }
        if Set(filled.map(\.emoji)).count < filled.count { return Text("Two moods have the same emoji. Until you change one, your old set stays.") }
        return nil
    }
}

/// A text of the server, like a default mood, in the person's language.
func localized(_ key: String, _ locale: Locale) -> String {
    var text = LocalizedStringResource(String.LocalizationValue(key))
    text.locale = locale
    return String(localized: text)
}
