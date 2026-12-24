import SwiftUI

struct EntryLine: View {
    var entry: Entry
    var showsDate = false

    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            Poster(card: entry.title, size: .w185, radius: 8).frame(width: 54)
            VStack(alignment: .leading, spacing: 3) {
                Text(entry.title.title).font(.headline)
                if let episode = entry.episodeText { episode.font(.subheadline).foregroundStyle(.secondary) }
                EntryNotes(entry: entry)
                if showsDate, let date = entry.date.flatMap(Day.date) {
                    Text(date, format: .dateTime.weekday(.wide).day().month(.wide)).font(.footnote).foregroundStyle(.secondary)
                }
            }
            Spacer(minLength: 0)
        }
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }
}

struct EntryNotes: View {
    var entry: Entry

    var body: some View {
        if entry.rating != nil || !entry.moods.isEmpty {
            HStack(spacing: 8) {
                if let rating = entry.rating { RatingLabel(rating: rating) }
                if !entry.moods.isEmpty { Text(entry.moods.joined(separator: " ")) }
            }
        }
        if !entry.note.isEmpty { Text(entry.note).font(.subheadline) }
        let extra = entry.fields.sorted { $0.key < $1.key }.map(\.value).filter { !$0.isEmpty } + entry.tags.map { "#" + $0 }
        if !extra.isEmpty { Text(extra.joined(separator: " · ")).font(.footnote).foregroundStyle(.secondary) }
    }
}
