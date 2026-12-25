import SwiftUI

/// All months below each other, and all years once zoomed out. Zooms with two fingers, a tap on a month or the year in the bar.
struct DiaryCalendar: View {
    var person: Person?
    /// The one at the top.
    @Binding var month: Month
    @Environment(Session.self) private var session
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var years: [Int]?
    @State private var failure: Failure?
    @State private var zoomedOut = false
    /// Where the zoom comes from or goes to.
    @State private var anchor = UnitPoint.center
    @State private var places = Places()
    @State private var months: [Month: MonthSection.Loaded] = [:]
    @State private var counts: [Int: YearSection.Loaded] = [:]
    @State private var selected: String?
    @State private var recap: RecapYear?

    /// Where the small months are. Not observed: it changes with every bit of scrolling.
    final class Places {
        var frames: [Month: CGRect] = [:]
        var size = CGSize(width: 1, height: 1)
    }

    nonisolated static let space = "calendar"

    var body: some View {
        ZStack {
            if let years {
                if zoomedOut { yearList(years).transition(zoom(2.5)) } else { monthList(years).transition(zoom(0.35)) }
            } else {
                LoadingOrFailed(failure: failure)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .coordinateSpace(.named(Self.space))
        .onGeometryChange(for: CGSize.self) { $0.size } action: { places.size = $0 }
        .contentShape(.rect)
        .simultaneousGesture(MagnifyGesture().onChanged { pinch in
            if zoomedOut, pinch.magnification > 1.25 {
                if let found = places.frames.first(where: { $0.value.contains(pinch.startLocation) }) { zoomIn(found.key) }
            } else if !zoomedOut, pinch.magnification < 0.8 {
                zoomOut()
            }
        })
        .toolbar {
            if !zoomedOut {
                ToolbarItem(placement: .topBarLeading) {
                    Button(action: zoomOut) { Label(String(month.year), systemImage: "chevron.left").labelStyle(.titleAndIcon) }
                        .accessibilityHint("Shows the whole year")
                }
            }
        }
        .fullScreenCover(item: $recap) { RecapPage(year: $0.id) }
        .task(id: session.revision) { await load() }
    }

    private func monthList(_ years: [Int]) -> some View {
        let now = Month()
        let all = years.flatMap { year in (1 ... (year == now.year ? now.month : 12)).map { Month(year: year, month: $0) } }
        return ScrollView {
            LazyVStack(alignment: .leading, spacing: 32) {
                ForEach(all, id: \.self) { month in
                    MonthSection(person: person, month: month, loaded: $months[month], selected: $selected)
                }
            }
            .scrollTargetLayout()
            .padding(.horizontal, 20).padding(.bottom, ChatButton.room)
        }
        .scrollPosition(id: Binding<Month?> { month } set: { if let top = $0 { month = top } }, anchor: .top)
        .readable(640)
        .swipeActionsContainer()
    }

    private func yearList(_ years: [Int]) -> some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 36) {
                ForEach(years, id: \.self) { year in
                    YearSection(person: person, year: year, loaded: $counts[year], places: places, open: zoomIn) { recap = RecapYear(id: year) }
                }
            }
            .scrollTargetLayout()
            .padding(.horizontal, 20).padding(.bottom, ChatButton.room)
        }
        .scrollPosition(id: .constant(Optional(month.year)), anchor: .top)
        .readable(820)
    }

    private func zoom(_ scale: CGFloat) -> AnyTransition {
        reduceMotion ? .opacity : .scale(scale: scale, anchor: anchor).combined(with: .opacity)
    }

    private func zoomIn(_ chosen: Month) {
        if let frame = places.frames[chosen] { anchor = UnitPoint(x: frame.midX / places.size.width, y: frame.midY / places.size.height) }
        month = chosen
        change(to: false)
    }

    private func zoomOut() {
        // Roughly where the month will be: its year starts at the top, three months in a row.
        anchor = UnitPoint(x: (Double((month.month - 1) % 3) + 0.5) / 3, y: 0.2 + 0.2 * Double((month.month - 1) / 3))
        change(to: true)
    }

    /// One turn later: a view that leaves keeps the transition it was last drawn with, and that needs the new anchor.
    private func change(to out: Bool) {
        Task { withAnimation(.snappy) { zoomedOut = out } }
    }

    private func load() async {
        do {
            let now = Month().year
            let data: Year = try await session.get("diary/\(now)", person.map { ["user": String($0.id)] } ?? [:])
            years = Array(min(data.years.min() ?? now, now) ... now)
            failure = nil
        } catch {
            if !error.isCancellation { failure = Failure(error) { Task { await load() } } }
        }
    }
}

struct MonthSection: View {
    struct Loaded {
        var revision: Int
        var entries: [Entry]
    }

    var person: Person?
    var month: Month
    @Binding var loaded: Loaded?
    @Binding var selected: String?
    @Environment(Session.self) private var session
    @State private var failure: Failure?

    var body: some View {
        let days = Dictionary(grouping: loaded?.entries ?? []) { $0.date ?? "" }
        VStack(alignment: .leading, spacing: 14) {
            Text(month.first, format: .dateTime.month(.wide).year()).font(.title2.bold()).accessibilityAddTraits(.isHeader)
            if loaded == nil, let failure { LoadingOrFailed(failure: failure) } else { StaleNote(failure: failure) }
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
        .task(id: session.revision) { await load() }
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
        let revision = session.revision
        guard loaded?.revision != revision else { return }
        do {
            let query = ["month": month.key].merging(person.map { ["user": String($0.id)] } ?? [:]) { $1 }
            let page: DiaryPage = try await session.get("diary", query)
            loaded = Loaded(revision: revision, entries: page.entries)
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
