import SwiftUI

/// Twelve small months, days with entries coloured in.
struct YearSection: View {
    struct Loaded {
        var revision: Int
        var days: [String: Int]
    }

    var person: Person?
    var year: Int
    @Binding var loaded: Loaded?
    var places: DiaryCalendar.Places
    var open: (Month) -> Void
    var recap: () -> Void
    @Environment(Session.self) private var session
    @State private var failure: Failure?

    var body: some View {
        let days = loaded?.days ?? [:]
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(verbatim: "\(year)").font(.title.bold()).accessibilityAddTraits(.isHeader)
                    if loaded != nil { Text("\(days.values.reduce(0, +)) entries").font(.subheadline).foregroundStyle(.muted) }
                }
                Spacer()
                if person == nil, !days.isEmpty {
                    Button(action: recap) { Label("Your \(String(year))", systemImage: "play.fill") }.buttonStyle(.glassProminent)
                }
            }
            if loaded == nil, let failure { LoadingOrFailed(failure: failure) } else { StaleNote(failure: failure) }
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 100, maximum: 190), spacing: 18, alignment: .top)], alignment: .leading, spacing: 22) {
                ForEach(months, id: \.self) { month in
                    Button { open(month) } label: { MiniMonth(month: month, days: days) }.buttonStyle(.plain)
                        .onGeometryChange(for: CGRect.self) { $0.frame(in: .named(DiaryCalendar.space)) } action: { places.frames[month] = $0 }
                        .onDisappear { places.frames[month] = nil }
                }
            }
        }
        .task(id: session.revision) { await load() }
    }

    private var months: [Month] {
        let now = Month()
        return (1 ... (year == now.year ? now.month : 12)).map { Month(year: year, month: $0) }
    }

    private func load() async {
        let revision = session.revision
        guard loaded?.revision != revision else { return }
        do {
            let data: Year = try await session.get("diary/\(year)", person.map { ["user": String($0.id)] } ?? [:])
            loaded = Loaded(revision: revision, days: data.days)
            failure = nil
        } catch {
            if !error.isCancellation { failure = Failure(error) { Task { await load() } } }
        }
    }
}

private struct MiniMonth: View {
    var month: Month
    var days: [String: Int]
    @Environment(\.palette) private var palette

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(month.first, format: .dateTime.month(.wide)).font(.subheadline.bold()).lineLimit(1).minimumScaleFactor(0.7)
            Canvas { context, size in
                let step = size.width / 7, empty = month.leading(firstWeekday: Day.calendar.firstWeekday), today = Day.text(.now)
                for n in 1 ... month.days {
                    let at = empty + n - 1, day = month.day(n), count = days[day] ?? 0
                    let box = CGRect(x: CGFloat(at % 7) * step, y: CGFloat(at / 7) * step, width: step, height: step).insetBy(dx: 1, dy: 1)
                    let cell = Path(roundedRect: box, cornerRadius: step * 0.22)
                    let color = count == 0 ? palette.line.color.opacity(0.45) : palette.accent.color.opacity(0.2 + 0.2 * Double(min(count, 4)))
                    context.fill(cell, with: .color(color))
                    if day == today { context.stroke(cell, with: .color(palette.control.color), lineWidth: 1.5) }
                }
            }
            .aspectRatio(7 / 6, contentMode: .fit)
        }
        .contentShape(.rect)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(month.first, format: .dateTime.month(.wide)))
        .accessibilityValue(Text("\((1 ... month.days).reduce(0) { $0 + (days[month.day($1)] ?? 0) }) entries"))
        .accessibilityAddTraits(.isButton)
    }
}
