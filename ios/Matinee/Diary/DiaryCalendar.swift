import SwiftUI

struct DiaryCalendar: View {
    var person: Person?
    @Environment(Session.self) private var session
    @State private var month = Month()
    @State private var entries: [Entry]?
    @State private var failure: Failure?
    @State private var selected: String?

    private struct Load: Equatable {
        var month: Month
        var revision: Int
    }

    var body: some View {
        let days = Dictionary(grouping: entries ?? []) { $0.date ?? "" }
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                header
                if entries == nil, let failure { LoadingOrFailed(failure: failure) } else { StaleNote(failure: failure) }
                grid(days)
                if let selected, let list = days[selected] {
                    VStack(alignment: .leading, spacing: 14) {
                        Text(Day.date(selected) ?? .now, format: .dateTime.weekday(.wide).day().month(.wide)).font(.title3.bold())
                            .accessibilityAddTraits(.isHeader)
                        ForEach(list) { DiaryRow(entry: $0, editable: person == nil) }
                    }
                    .padding(.top, 8)
                }
            }
            .padding(.horizontal, 20).padding(.bottom, ChatButton.room)
        }
        .readable(640)
        .swipeActionsContainer()
        .task(id: Load(month: month, revision: session.revision)) { await load() }
    }

    private var header: some View {
        HStack {
            Text(month.first, format: .dateTime.month(.wide).year()).font(.title2.bold())
                .contentTransition(.opacity).accessibilityAddTraits(.isHeader)
            Spacer()
            Button("Previous month", systemImage: "chevron.left") { go(-1) }
            Button("Next month", systemImage: "chevron.right") { go(1) }.disabled(month == Month())
        }
        .labelStyle(.iconOnly).buttonStyle(.glass).buttonBorderShape(.circle)
    }

    private func go(_ step: Int) {
        entries = nil
        selected = nil
        withAnimation { month = month.adding(step) }
    }

    private func grid(_ days: [String: [Entry]]) -> some View {
        let first = Day.calendar.firstWeekday
        return LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 5), count: 7), spacing: 5) {
            ForEach(0 ..< 7, id: \.self) { i in
                // 4 January 1970 was a Sunday, weekday 1.
                Text(Date(timeIntervalSince1970: Double(2 + first + i) * 86400 + 43200), format: Date.FormatStyle(timeZone: .gmt).weekday(.narrow))
                    .font(.caption.weight(.semibold)).foregroundStyle(.muted).accessibilityHidden(true)
            }
            ForEach(-month.leading(firstWeekday: first) ..< 0, id: \.self) { _ in Color.clear }
            ForEach(Array(1 ... month.days), id: \.self) { n in
                let day = month.day(n)
                DayCell(day: day, number: n, entries: days[day] ?? [], selected: selected == day) {
                    withAnimation { selected = selected == day ? nil : day }
                }
            }
        }
    }

    private func load() async {
        do {
            let query = ["month": month.key].merging(person.map { ["user": String($0.id)] } ?? [:]) { $1 }
            let page: DiaryPage = try await session.get("diary", query)
            entries = page.entries
            failure = nil
        } catch {
            if !error.isCancellation { failure = Failure(error) { Task { await load() } } }
        }
    }
}

private struct DayCell: View {
    var day: String
    var number: Int
    var entries: [Entry]
    var selected: Bool
    var action: () -> Void
    @Environment(\.palette) private var palette

    var body: some View {
        let today = day == Day.text(.now)
        Group {
            if let entry = entries.first {
                Button(action: action) {
                    Poster(card: entry.title, size: .w185, radius: 8)
                        .overlay(alignment: .topLeading) { badge("\(number)") }
                        .overlay(alignment: .bottomTrailing) {
                            if entries.count > 1 { badge("+\(entries.count - 1)") }
                            else if let mood = entry.moods.first { Text(mood).font(.callout).padding(2) }
                        }
                        .overlay { ring(selected || today) }
                }
                .buttonStyle(.plain)
                .accessibilityLabel(Text(Day.date(day) ?? .now, format: .dateTime.day().month(.wide)))
                .accessibilityValue(spoken)
                .accessibilityAddTraits(selected ? .isSelected : [])
            } else {
                RoundedRectangle(cornerRadius: 8).fill(palette.line.color.opacity(0.4)).aspectRatio(2 / 3, contentMode: .fit)
                    .overlay(alignment: .topLeading) {
                        Text(verbatim: "\(number)").font(.caption2.bold()).foregroundStyle(.muted).padding(6)
                    }
                    .overlay { ring(today) }
                    .accessibilityHidden(true)
            }
        }
        // Seven columns leave no room for more; the day's list below grows instead.
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
    }

    private var spoken: Text {
        entries.map { entry in entry.part.map { Text("\(entry.title.title) · \($0)") } ?? Text(verbatim: entry.title.title) }
            .reduce(nil as Text?) { all, next in all.map { Text("\($0) · \(next)") } ?? next } ?? Text(verbatim: "")
    }

    private func badge(_ text: String) -> some View {
        Text(verbatim: text).font(.caption2.bold()).foregroundStyle(.white)
            .padding(.horizontal, 5).padding(.vertical, 1).background(.black.opacity(0.72), in: .capsule).padding(3)
    }

    @ViewBuilder private func ring(_ on: Bool) -> some View {
        if on { RoundedRectangle(cornerRadius: 8).strokeBorder(palette.accent.color, lineWidth: 2.5) }
    }
}
