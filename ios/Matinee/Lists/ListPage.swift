import SwiftUI

struct ListPage: View {
    /// What the page before already knew.
    let list: NamedList
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @Environment(\.dismiss) private var dismiss
    @State private var filled: FilledList?
    @State private var failure: Failure?
    @State private var editing = false

    var body: some View {
        let list = filled?.list ?? list
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                VStack(alignment: .leading, spacing: 2) {
                    list.whose
                    if list.member, list.public { Text("Everyone can look at it") }
                }
                .foregroundStyle(.muted).padding(.horizontal, 20)
                StaleNote(failure: filled == nil ? nil : failure).padding(.horizontal, 20)
                if let filled {
                    TitleGrid(place: String(list.id), saved: filled.titles) {
                        ContentUnavailableView(
                            "Nothing on this list yet", systemImage: "list.bullet",
                            description: list.member ? Text("Open a title and tap Lists to add it.") : nil)
                    }
                } else {
                    LoadingOrFailed(failure: failure)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.bottom, 32)
        }
        .background { palette.background.color.ignoresSafeArea() }
        .navigationTitle(Text(verbatim: list.name))
        .navigationBarTitleDisplayMode(.large)
        .toolbar { if list.mine { Button("Edit") { editing = true } } }
        .resizesPosters()
        .refreshable { await load() }
        .task(id: session.revision) { await load() }
        .sheet(isPresented: $editing) { ListEditor(list: list) { dismiss() } }
    }

    private func load() async {
        do {
            let fresh: FilledList = try await session.get("lists/\(list.id)")
            withAnimation { filled = fresh }
            failure = nil
        } catch {
            if !error.isCancellation { failure = Failure(error) { Task { await load() } } }
        }
    }
}
