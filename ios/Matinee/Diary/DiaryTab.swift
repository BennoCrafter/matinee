import SwiftUI

struct DiaryTab: View {
    private enum Mode { case timeline, calendar, year }

    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @State private var mode = Mode.timeline
    @State private var month = Month()
    @State private var people: [Person] = []
    /// Whose diary: nil is one's own.
    @State private var person: Person?

    var body: some View {
        TitleStack {
            Group {
                switch mode {
                case .timeline: DiaryTimeline(person: person)
                case .calendar: DiaryCalendar(person: person, month: $month)
                case .year:
                    DiaryYear(person: person) { chosen in
                        month = chosen
                        withAnimation { mode = .calendar }
                    }
                }
            }
            .id(person?.id)
            .background { palette.background.color.ignoresSafeArea() }
            .navigationTitle(person.map { Text("Diary of \($0.name)") } ?? Text("Diary"))
            .toolbarTitleDisplayMode(.inlineLarge)
            .toolbar {
                if !people.isEmpty {
                    Menu("Whose diary", systemImage: person == nil ? "person.2" : "person.2.fill") {
                        Picker("Whose diary", selection: $person) {
                            Text("My diary").tag(Person?.none)
                            ForEach(people) { Text($0.name).tag(Optional($0)) }
                        }
                    }
                }
                Picker("View", selection: $mode) {
                    Label("Timeline", systemImage: "list.bullet").tag(Mode.timeline)
                    Label("Calendar", systemImage: "calendar").tag(Mode.calendar)
                    Label("Year", systemImage: "square.grid.3x3").tag(Mode.year)
                }
                .pickerStyle(.segmented)
                .frame(minWidth: 132, maxWidth: 170)
            }
            .overlay(alignment: .bottomTrailing) { ChatButton() }
            .ignoresSafeArea(.keyboard)
            .task(id: session.revision) {
                guard let all: [Person] = try? await session.get("users") else { return }
                people = all.filter { $0.public && $0.id != session.me?.id }
                if let person, !people.contains(where: { $0.id == person.id }) { self.person = nil }
            }
        }
    }
}
