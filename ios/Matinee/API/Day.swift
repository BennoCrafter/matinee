import Foundation

/// The contract's `YYYY-MM-DD` as local dates.
nonisolated enum Day {
    static var calendar: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.locale = .current
        calendar.firstWeekday = Calendar.current.firstWeekday
        return calendar
    }

    static func date(_ text: String) -> Date? {
        let parts = text.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        // Noon exists on every day, midnight doesn't where clocks change at night.
        return calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2], hour: 12))
    }

    static func text(_ date: Date) -> String {
        let c = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
    }
}

nonisolated struct Month: Hashable, Sendable {
    var year: Int
    var month: Int

    init(year: Int, month: Int) { (self.year, self.month) = (year, month) }

    init(_ date: Date = .now) {
        let c = Day.calendar.dateComponents([.year, .month], from: date)
        year = c.year!
        month = c.month!
    }

    var key: String { String(format: "%04d-%02d", year, month) }
    var first: Date { Day.date(key + "-01")! }

    func adding(_ months: Int) -> Month {
        Month(Day.calendar.date(byAdding: .month, value: months, to: first)!)
    }

    func day(_ n: Int) -> String { key + String(format: "-%02d", n) }

    var days: Int { Day.calendar.range(of: .day, in: .month, for: first)!.count }

    /// Empty cells before the 1st.
    func leading(firstWeekday: Int) -> Int {
        (Day.calendar.component(.weekday, from: first) - firstWeekday + 7) % 7
    }
}
