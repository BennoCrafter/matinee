import SwiftUI

struct ThemePage: View {
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @Environment(\.self) private var environment
    @State private var custom: Color?

    var body: some View {
        let current = session.me?.settings.theme.color
        Form {
            Section {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 58), spacing: 12)], spacing: 14) {
                    swatch(nil, current)
                    ForEach(Palette.presets, id: \.self) { swatch($0, current) }
                }
                .padding(.vertical, 8)
                ColorPicker("Your own colour", selection: Binding { custom ?? color(current) } set: { custom = $0 }, supportsOpacity: false)
            } footer: {
                Text("One colour tints background, cards and buttons. Text stays readable on all of them.").foregroundStyle(.muted)
            }
            .listRowBackground(palette.card.color)
        }
        .modifier(ThemedForm())
        .navigationTitle("Colour")
        .task(id: custom) {
            // The picker reports every step of a drag.
            guard let custom, (try? await Task.sleep(for: .milliseconds(400))) != nil else { return }
            let c = custom.resolve(in: environment)
            let hex = "#" + [c.red, c.green, c.blue].map { String(format: "%02x", Int((min(max($0, 0), 1) * 255).rounded())) }.joined()
            session.save { $0.theme.color = hex }
        }
    }

    private func color(_ hex: String?) -> Color {
        guard let rgb = hex.flatMap(OKLCH.init(hex:))?.rgb else { return .gray }
        return Color(red: rgb.x, green: rgb.y, blue: rgb.z)
    }

    private func swatch(_ hex: String?, _ current: String?) -> some View {
        let on = hex?.lowercased() == current?.lowercased()
        let shades = Palette(hex: hex)
        return Button {
            custom = nil
            session.save { $0.theme.color = hex }
        } label: {
            Circle().fill(shades.background.color)
                .overlay { Circle().inset(by: 11).fill(hex == nil ? shades.accent.color : color(hex)) }
                .overlay { Circle().strokeBorder(on ? palette.accent.color : palette.line.color, lineWidth: on ? 3 : 1) }
                .overlay { if on { Image(systemName: "checkmark").font(.headline).foregroundStyle(hex == nil ? shades.onAccent.color : .white).shadow(radius: hex == nil ? 0 : 2) } }
                .frame(width: 54, height: 54)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Self.names[hex ?? ""] ?? "Neutral")
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    private static let names: [String: LocalizedStringKey] = Dictionary(uniqueKeysWithValues: zip(
        Palette.presets, ["Terracotta", "Honey", "Sage", "Pine", "Navy", "Cornflower", "Orchid", "Rosewood"]))
}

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
