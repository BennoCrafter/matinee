import SwiftUI

struct DiaryTimeline: View {
    var person: Person?
    @Environment(Session.self) private var session
    @State private var entries: [Entry]?
    @State private var next: String?
    @State private var failure: Failure?
    @State private var open: Set<Int> = []

    var body: some View {
        let days = diaryDays(entries ?? [])
        List {
            Group {
                StaleNote(failure: entries == nil ? nil : failure)
                if entries == nil {
                    LoadingOrFailed(failure: failure)
                } else if days.isEmpty {
                    ContentUnavailableView(
                        "No entries yet", systemImage: "book",
                        description: Text("What you watch shows up here, day by day."))
                }
                ForEach(days) { day in
                    ForEach(day.items) { item in
                        let isFirst = item.id == day.items.first?.id
                        HStack(alignment: .top, spacing: 12) {
                            DayLabel(date: day.date).opacity(isFirst ? 1 : 0).accessibilityHidden(!isFirst)
                            if item.entries.count == 1 {
                                DiaryRow(entry: item.first, editable: person == nil)
                            } else {
                                EpisodeGroup(item: item, editable: person == nil, open: open.contains(item.id)) {
                                    withAnimation { open.formSymmetricDifference([item.id]) }
                                }
                            }
                        }
                        .padding(.top, isFirst ? 10 : 0)
                    }
                }
                if next != nil {
                    ProgressView().frame(maxWidth: .infinity).task { await loadMore() }.id(next)
                }
            }
            .listRowBackground(Color.clear)
            .listRowSeparator(.hidden)
            .listRowInsets(.init(top: 6, leading: 16, bottom: 6, trailing: 20))
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .contentMargins(.bottom, ChatButton.room, for: .scrollContent)
        .readable()
        .refreshable { await load() }
        .task(id: session.revision) { await load() }
    }

    private var query: [String: String] { person.map { ["user": String($0.id)] } ?? [:] }

    private func load() async {
        // Only one's own diary is kept for offline.
        let key = person == nil ? "diary" : nil
        if entries == nil, let key, let page: DiaryPage = session.cached(key) { entries = page.entries }
        do {
            // As much as is on screen already, so that an edit further down doesn't throw the list back.
            let limit = min(max(50, entries?.count ?? 0), 200)
            let page: DiaryPage = try await session.get("diary", query.merging(["limit": String(limit)]) { $1 }, cacheAs: key)
            withAnimation(entries == nil ? nil : .default) { entries = page.entries }
            next = page.next
            failure = nil
        } catch {
            if !error.isCancellation { failure = Failure(error) { Task { await load() } } }
        }
    }

    private func loadMore() async {
        guard let cursor = next else { return }
        do {
            let page: DiaryPage = try await session.get("diary", query.merging(["limit": "50", "before": cursor]) { $1 })
            guard cursor == next else { return }
            let known = Set((entries ?? []).map(\.id))
            entries = (entries ?? []) + page.entries.filter { !known.contains($0.id) }
            next = page.next
        } catch {
            if !error.isCancellation { next = nil; failure = Failure(error) }
        }
    }
}

private struct DayLabel: View {
    var date: String?
    @ScaledMetric private var width = 40

    var body: some View {
        VStack(spacing: 0) {
            if let day = date.flatMap(Day.date) {
                Text(Day.calendar.component(.day, from: day), format: .number).font(.title2.bold())
                Text(day, format: .dateTime.month(.abbreviated)).font(.footnote.weight(.semibold)).foregroundStyle(.muted)
            } else {
                Text("No date").font(.caption.weight(.semibold)).foregroundStyle(.muted).multilineTextAlignment(.center)
            }
        }
        .minimumScaleFactor(0.6)
        .frame(width: min(width, 72))
        .accessibilityElement(children: .combine)
    }
}

struct DiaryRow: View {
    var entry: Entry
    var editable: Bool
    /// Under its show's heading: without poster and title.
    var small = false
    @Environment(Session.self) private var session
    @State private var deleting = false
    @State private var failure: Failure?

    var body: some View {
        Button { if editable { session.editing = entry } } label: {
            if small {
                HStack(alignment: .top, spacing: 14) {
                    VStack(alignment: .leading, spacing: 3) {
                        entry.part?.font(.subheadline.weight(.semibold))
                        EntryNotes(entry: entry)
                    }
                    Spacer(minLength: 0)
                    if editable { EditMark() }
                }
                .frame(minHeight: 32, alignment: .top).contentShape(.rect)
            } else {
                EntryLine(entry: entry, editable: editable)
            }
        }
        .buttonStyle(.plain)
        .swipeActions {
            if editable { Button("Delete", systemImage: "trash", action: askOrDelete).tint(.red) }
        }
        .contextMenu {
            if editable { Button("Edit", systemImage: "pencil") { session.editing = entry } }
            NavigationLink(value: Route(entry.title, from: "diary")) { Label("Open \(entry.title.title)", systemImage: "info.circle") }
            if editable { Button("Delete", systemImage: "trash", role: .destructive, action: askOrDelete) }
        }
        .confirmationDialog("Delete this entry?", isPresented: $deleting, titleVisibility: .visible) {
            Button("Delete entry", role: .destructive, action: delete)
        } message: {
            Text("Your rating, moods and note go with it.")
        }
        .failureAlert($failure)
    }

    private func askOrDelete() {
        if entry.hasDetails { deleting = true } else { delete() }
    }

    private func delete() {
        Task {
            do {
                try await session.delete("entries/\(entry.id)")
                session.revision += 1
            } catch { failure = Failure(error, retry: delete) }
        }
    }
}

private struct EpisodeGroup: View {
    var item: DiaryDay.Item
    var editable: Bool
    var open: Bool
    var toggle: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Button(action: toggle) {
                HStack(alignment: .top, spacing: 14) {
                    Poster(card: item.first.title, size: .w185, radius: 8).frame(width: 54)
                    VStack(alignment: .leading, spacing: 3) {
                        Text(item.first.title.title).font(.headline)
                        Text("\(item.entries.count) episodes").font(.subheadline).foregroundStyle(.muted)
                        if !open {
                            ForEach(item.entries.reversed()) { entry in
                                entry.part?.font(.footnote).foregroundStyle(.muted).lineLimit(1)
                            }
                        }
                    }
                    Spacer(minLength: 0)
                    Image(systemName: "chevron.down").font(.footnote.bold()).foregroundStyle(.muted)
                        .rotationEffect(.degrees(open ? 180 : 0)).padding(.top, 4)
                }
                .contentShape(.rect)
                .accessibilityElement(children: .combine)
            }
            .buttonStyle(.plain)
            .accessibilityHint(open ? "Hides the episodes" : "Shows the episodes")
            if open {
                ForEach(item.entries.reversed()) { DiaryRow(entry: $0, editable: editable, small: true).padding(.leading, 68) }
            }
        }
    }
}
