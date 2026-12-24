import SwiftUI

/// Twelve small months, days with entries coloured in. A month opens in the calendar.
struct DiaryYear: View {
    var person: Person?
    var open: (Month) -> Void
    @Environment(Session.self) private var session
    @State private var year = Month().year
    @State private var data: Year?
    @State private var failure: Failure?
    @State private var recap: RecapYear?

    private struct Load: Equatable {
        var year: Int
        var revision: Int
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                header
                if data == nil { LoadingOrFailed(failure: failure) } else { StaleNote(failure: failure) }
                if let data {
                    if data.days.isEmpty {
                        Text("Nothing logged this year.").foregroundStyle(.muted)
                    } else {
                        summary(data.days.values.reduce(0, +))
                    }
                    grid(data.days)
                }
            }
            .padding(.horizontal, 20).padding(.bottom, ChatButton.room)
        }
        .readable(820)
        .task(id: Load(year: year, revision: session.revision)) { await load() }
        .fullScreenCover(item: $recap) { RecapPage(year: $0.id) }
    }

    private var header: some View {
        HStack {
            Text(verbatim: "\(year)").font(.title2.bold()).contentTransition(.numericText()).accessibilityAddTraits(.isHeader)
            Spacer()
            Button("Previous year", systemImage: "chevron.left") { go(-1) }
            Button("Next year", systemImage: "chevron.right") { go(1) }.disabled(year >= Month().year)
        }
        .labelStyle(.iconOnly).buttonStyle(.glass).buttonBorderShape(.circle)
    }

    private func summary(_ total: Int) -> some View {
        HStack {
            Text("\(total) entries").foregroundStyle(.muted)
            Spacer()
            if person == nil {
                Button { recap = RecapYear(id: year) } label: { Label("Your \(String(year))", systemImage: "play.fill") }
                    .buttonStyle(.glassProminent)
            }
        }
    }

    private func grid(_ days: [String: Int]) -> some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 100, maximum: 190), spacing: 18, alignment: .top)], alignment: .leading, spacing: 22) {
            ForEach(months, id: \.self) { month in
                Button { open(month) } label: { MiniMonth(month: month, days: days) }.buttonStyle(.plain)
            }
        }
    }

    private var months: [Month] {
        (1 ... 12).map { Month(year: year, month: $0) }.filter { $0.key <= Month().key }
    }

    private func go(_ step: Int) {
        data = nil
        withAnimation { year += step }
    }

    private func load() async {
        do {
            data = try await session.get("diary/\(year)", person.map { ["user": String($0.id)] } ?? [:])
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
