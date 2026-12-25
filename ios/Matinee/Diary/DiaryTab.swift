import SwiftUI

struct DiaryTab: View {
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @State private var calendar = false
    @State private var month = Month()
    @State private var people: [Person] = []
    /// Whose diary: nil is one's own.
    @State private var person: Person?

    var body: some View {
        TitleStack {
            Group {
                if calendar { DiaryCalendar(person: person, month: $month) } else { DiaryTimeline(person: person) }
            }
            .id(person?.id)
            .background { palette.background.color.ignoresSafeArea() }
            .navigationTitle(person.map { Text("Diary of \($0.name)") } ?? Text("Diary"))
            // The calendar has its way back to the year where the large title would be.
            .toolbarTitleDisplayMode(calendar ? .inline : .inlineLarge)
            .toolbar {
                if !people.isEmpty {
                    Menu("Whose diary", systemImage: person == nil ? "person.2" : "person.2.fill") {
                        Picker("Whose diary", selection: $person) {
                            Text("My diary").tag(Person?.none)
                            ForEach(people) { Text($0.name).tag(Optional($0)) }
                        }
                    }
                }
                Button(calendar ? "Timeline" : "Calendar", systemImage: calendar ? "list.bullet" : "calendar") { withAnimation { calendar.toggle() } }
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
