import Foundation

/// A day of the diary. Several episodes of one show on a day are one item.
nonisolated struct DiaryDay: Identifiable, Equatable, Sendable {
    struct Item: Identifiable, Equatable, Sendable {
        var entries: [Entry]
        /// The oldest entry, because newer ones join the group.
        var id: Int { entries.last!.id }
        var first: Entry { entries[0] }
    }

    var date: String?
    var items: [Item]
    var id: String { date ?? "" }
}

/// Keeps the server's order, newest first and undated last.
nonisolated func diaryDays(_ entries: [Entry]) -> [DiaryDay] {
    var days: [DiaryDay] = []
    for entry in entries {
        if days.isEmpty || days.last?.date != entry.date { days.append(DiaryDay(date: entry.date, items: [])) }
        let day = days.count - 1
        if entry.date != nil, entry.episode != nil,
           let item = days[day].items.firstIndex(where: { $0.first.title.id == entry.title.id && $0.first.episode != nil }) {
            days[day].items[item].entries.append(entry)
        } else {
            days[day].items.append(.init(entries: [entry]))
        }
    }
    return days
}
