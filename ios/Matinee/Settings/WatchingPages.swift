import SwiftUI

struct ServicesPage: View {
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @State private var search = ""
    /// Ticked ones on top, but only when the page opens: rows must not jump away under the finger.
    @State private var top: Set<Int> = []

    var body: some View {
        let chosen = Set(session.me?.settings.services ?? [])
        let all = session.meta?.providers ?? []
        let found = search.isEmpty ? all : all.filter { $0.name.localizedStandardContains(search) }
        List {
            Section {
                ForEach(found.filter { top.contains($0.id) } + found.filter { !top.contains($0.id) }) { provider in
                    Toggle(isOn: Binding { chosen.contains(provider.id) } set: { on in
                        session.save { $0.services = $0.services.filter { $0 != provider.id } + (on ? [provider.id] : []) }
                    }) {
                        HStack(spacing: 12) {
                            Logo(path: provider.logo, size: 34)
                            Text(provider.name)
                        }
                    }
                }
            } footer: {
                if all.isEmpty { Text("Your server doesn't know any services yet. It needs a TMDB key, which an admin sets up under Plugins.").foregroundStyle(.muted) }
            }
            .listRowBackground(palette.card.color)
        }
        .overlay { if found.isEmpty, !all.isEmpty { ContentUnavailableView("No service has this name", systemImage: "magnifyingglass") } }
        .modifier(ThemedForm())
        .searchable(text: $search, prompt: "Service")
        .navigationTitle("Streaming services")
        .onAppear { top = chosen }
    }
}

struct SourcesPage: View {
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette

    var body: some View {
        let known = Dictionary((session.meta?.sources ?? []).map { ($0.source, $0) }) { $1 }
        let sources = (session.me?.settings.watch ?? []).filter { known[$0.source] != nil }
        List {
            Section {
                ForEach(sources) { item in
                    if let source = known[item.source] {
                        Toggle(isOn: Binding { item.on && source.ready } set: { on in
                            session.save { settings in
                                if let i = settings.watch.firstIndex(where: { $0.source == item.source }) { settings.watch[i].on = on }
                            }
                        }) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(LocalizedStringKey(source.label))
                                Group {
                                    if source.ready { Text(LocalizedStringKey(source.description)) }
                                    else { Text("Not set up yet. An admin can do that under Plugins.") }
                                }
                                .font(.footnote).foregroundStyle(.muted)
                            }
                        }
                        .disabled(!source.ready)
                    }
                }
                .onMove { from, to in
                    var order = sources
                    order.move(fromOffsets: from, toOffset: to)
                    session.save { settings in
                        settings.watch = order + settings.watch.filter { item in !order.contains { $0.source == item.source } }
                    }
                }
            } footer: {
                Text("The first one that has a title becomes its watch button. Drag to change the order.").foregroundStyle(.muted)
            }
            .listRowBackground(palette.card.color)
        }
        // Always shows the handles.
        .environment(\.editMode, .constant(.active))
        .modifier(ThemedForm())
        .navigationTitle("Where to look first")
    }
}
