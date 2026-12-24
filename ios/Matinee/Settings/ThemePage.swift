import SwiftUI

struct ThemePage: View {
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @Environment(\.self) private var environment
    @State private var custom: Color?

    var body: some View {
        let theme = session.me?.settings.theme ?? .init()
        Form {
            Section {
                Picker("Brightness", selection: Binding { theme.mode ?? .auto } set: { mode in session.save { $0.theme.mode = mode } }) {
                    Text("Automatic").tag(Settings.Theme.Mode.auto)
                    Text("Light").tag(Settings.Theme.Mode.light)
                    Text("Dark").tag(Settings.Theme.Mode.dark)
                }
                .pickerStyle(.segmented)
                .listRowInsets(.init()).listRowBackground(Color.clear)
            }
            Section {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 140), spacing: 14)], spacing: 18) {
                    card(Text(verbatim: "matinee"), .neutral, on: theme.name == nil && theme.color == nil) { $0.name = nil; $0.color = nil }
                    ForEach(session.meta?.themes ?? []) { item in
                        card(Text(verbatim: item.label), Palette(item), on: theme.name == item.name) { $0.name = item.name }
                    }
                    let own = theme.color ?? Palette.presets[6]
                    card(Text("Own colour"), Palette(hex: own), on: theme.name == nil && theme.color != nil) { $0.name = nil; $0.color = own }
                }
                .listRowInsets(.init()).listRowBackground(Color.clear)
            }
            if theme.name == nil, let color = theme.color {
                Section("Own colour") {
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 52), spacing: 10)], spacing: 10) {
                        ForEach(Palette.presets, id: \.self) { swatch($0, color) }
                    }
                    .padding(.vertical, 6)
                    ColorPicker("Another colour", selection: Binding { custom ?? shown(color) } set: { custom = $0 }, supportsOpacity: false)
                }
                .listRowBackground(palette.card.color)
            }
        }
        .modifier(ThemedForm())
        .navigationTitle("Theme")
        .task(id: custom) {
            // The picker reports every step of a drag.
            guard let custom, (try? await Task.sleep(for: .milliseconds(400))) != nil else { return }
            let c = custom.resolve(in: environment)
            let hex = "#" + [c.red, c.green, c.blue].map { String(format: "%02x", Int((min(max($0, 0), 1) * 255).rounded())) }.joined()
            session.save { $0.theme.color = hex }
        }
    }

    private func card(_ name: Text, _ look: Palette, on: Bool, choose: @escaping (inout Settings.Theme) -> Void) -> some View {
        Button { session.save { choose(&$0.theme) } } label: {
            VStack(spacing: 8) {
                HStack(spacing: 0) {
                    ThemePreview(palette: look, dark: false)
                    ThemePreview(palette: look, dark: true)
                }
                .clipShape(.rect(cornerRadius: 16))
                .overlay { RoundedRectangle(cornerRadius: 16).strokeBorder(palette.line.color) }
                .padding(4)
                .overlay { if on { RoundedRectangle(cornerRadius: 20).strokeBorder(palette.accent.color, lineWidth: 3) } }
                HStack(spacing: 5) {
                    if on { Image(systemName: "checkmark.circle.fill").foregroundStyle(palette.accent.color).accessibilityHidden(true) }
                    name.lineLimit(1).minimumScaleFactor(0.7)
                }
                .font(.subheadline.weight(on ? .bold : .medium))
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    private func shown(_ hex: String) -> Color { OKLCH(hex: hex)?.color ?? .gray }

    private func swatch(_ hex: String, _ current: String) -> some View {
        let on = hex.lowercased() == current.lowercased()
        return Button {
            custom = nil
            session.save { $0.theme.color = hex }
        } label: {
            Circle().fill(shown(hex))
                .overlay { if on { Image(systemName: "checkmark").font(.headline).foregroundStyle(.white).shadow(radius: 2) } }
                .padding(4)
                .overlay { Circle().strokeBorder(on ? palette.accent.color : .clear, lineWidth: 3) }
                .frame(width: 48, height: 48)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Self.names[hex] ?? "Colour")
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    private static let names: [String: LocalizedStringKey] = Dictionary(uniqueKeysWithValues: zip(
        Palette.presets, ["Terracotta", "Honey", "Sage", "Pine", "Navy", "Cornflower", "Orchid", "Rosewood"]))
}

/// A tiny piece of the app: heading, a row with poster, and a button.
private struct ThemePreview: View {
    var palette: Palette
    var dark: Bool

    var body: some View {
        func color(_ shade: Palette.Shade) -> Color { (dark ? shade.dark : shade.light).color }
        return VStack(alignment: .leading, spacing: 7) {
            Capsule().fill(color(palette.text)).frame(width: 30, height: 6)
            HStack(spacing: 5) {
                RoundedRectangle(cornerRadius: 3).fill(color(palette.line)).frame(width: 16, height: 24)
                VStack(alignment: .leading, spacing: 4) {
                    Capsule().fill(color(palette.text)).frame(height: 4)
                    Capsule().fill(color(palette.muted)).frame(width: 16, height: 3)
                }
                Spacer(minLength: 0)
            }
            .padding(5)
            .background(color(palette.card), in: .rect(cornerRadius: 7))
            Capsule().fill(color(palette.accent)).frame(width: 34, height: 14)
                .overlay { Image(systemName: "checkmark").font(.system(size: 8, weight: .heavy)).foregroundStyle(color(palette.onAccent)) }
        }
        .padding(9)
        .frame(maxWidth: .infinity, minHeight: 96, alignment: .leading)
        .background(color(palette.background))
        .accessibilityHidden(true)
    }
}
