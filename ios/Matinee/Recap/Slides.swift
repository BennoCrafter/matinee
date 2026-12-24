import SwiftUI
import UIKit

/// One screen of the recap: a colour and what stands on it, from top to bottom.
struct Slide: Identifiable {
    enum Tone {
        case mustard, petrol, red, coral, cream

        static let ink = color("#2b1a10"), paper = color("#fffaea")
        private static func color(_ hex: String) -> Color { OKLCH(hex: hex)?.color ?? .black }

        /// Every pair has a contrast of at least 5.5.
        var ground: Color {
            switch self {
            case .mustard: Self.color("#eab02f")
            case .petrol: Self.color("#1f5a6e")
            case .red: Self.color("#9f293a")
            case .coral: Self.color("#f2705a")
            case .cream: Self.paper
            }
        }

        var text: Color {
            switch self {
            case .petrol, .red: Self.paper
            case .mustard, .coral, .cream: Self.ink
            }
        }
    }

    struct Picture {
        var path: String?
        var title: String
        var caption: Text?
    }

    struct Row {
        var label: Text
        var value: Int
        var share: Double
    }

    enum Block {
        case kicker(Text), text(Text), small(Text)
        /// A string, because its size depends on its longest word.
        case big(String)
        case posters([Picture]), faces([Picture])
        case months([Int], names: [String])
        case rows([Row])
        case stats([(value: Int, label: Text)])
    }

    var id: String
    var tone: Tone
    var blocks: [Block]
    var showsName: Bool { id != "start" && id != "summary" }

    var pictures: [String] {
        blocks.flatMap { block -> [String] in
            switch block {
            case .posters(let items), .faces(let items): items.compactMap(\.path)
            default: []
            }
        }
    }
}

extension Recap {
    /// The same screens as in the web app.
    func slides(scale: Settings.Scale, moods known: [Settings.Mood], locale: Locale) -> [Slide] {
        var slides: [Slide] = []
        func add(_ id: String, _ tone: Slide.Tone, _ blocks: Slide.Block?...) {
            slides.append(Slide(id: id, tone: tone, blocks: blocks.compactMap(\.self)))
        }
        func big(_ text: LocalizedStringResource) -> Slide.Block {
            var text = text
            text.locale = locale
            return .big(String(localized: text))
        }
        func day(_ text: String) -> Text { Text(Day.date(text) ?? .now, format: .dateTime.day().month(.wide)) }
        func poster(_ card: Card, _ caption: Text? = nil) -> Slide.Picture { .init(path: card.poster, title: card.title, caption: caption) }
        func moodText(_ emoji: String) -> String {
            let label = known.first { $0.emoji == emoji }?.label ?? ""
            return label.isEmpty ? emoji : "\(emoji) \(localized(label, locale))"
        }
        func joined(_ parts: [Text?]) -> Text {
            parts.compactMap(\.self).reduce(nil as Text?) { all, next in all.map { Text("\($0) · \(next)") } ?? next } ?? Text(verbatim: "")
        }
        func rows(_ items: [(Text, Int)]) -> Slide.Block {
            .rows(items.map { .init(label: $0.0, value: $0.1, share: Double($0.1) / Double(max(items[0].1, 1))) })
        }

        let hours = Int((Double(minutes) / 60).rounded())
        var ids = Set<String>()
        let covers = (top.map(\.title) + [first.title, last.title] + [show?.title, longest?.title].compactMap(\.self))
            .filter { $0.poster != nil && ids.insert($0.id).inserted }.prefix(3).map { Slide.Picture(path: $0.poster, title: "") }
        let name = Slide.Block.kicker(Text(verbatim: "matinee"))
        let counts = joined([films > 0 ? Text("\(films) films") : nil, shows > 0 ? Text("\(shows) shows") : nil, episodes > 0 ? Text("\(episodes) episodes") : nil])

        add("start", .mustard, name, big("Your \(String(year))"), .text(so_far ? Text("Here's what you've watched so far.") : Text("Here's what you watched.")), covers.count > 2 ? .posters(covers) : nil)

        add("total", .petrol, .kicker(Text("All together")),
            hours > 1 ? big("\(hours) hours") : nil, .text(counts),
            hours >= 48 ? .small(Text("That's \(hours / 24) whole days on the sofa. Without getting up.")) : nil)

        if months.count(where: { $0 > 0 }) > 1, let most = months.max(), let at = months.firstIndex(of: most) {
            let names = (1 ... 12).map { (Day.date("\(year)-\($0)-1") ?? .now).formatted(.dateTime.month(.wide).locale(locale)) }
            add("months", .coral, .kicker(Text("Your busiest month")), .big(names[at]), .text(Text("\(most) films and episodes")), .months(months, names: names),
                most >= 20 ? .small(Text("There was no getting you off the sofa.")) : nil)
        }

        if let best = top.first {
            add("top", .red, .kicker(top.count > 1 ? Text("Your favourites") : Text("Your favourite")), .text(Text(verbatim: best.title.title)),
                .posters(top.map { poster($0.title, Text(verbatim: scale == .ten ? "\($0.rating)/10" : "★ " + scale.number($0.rating, locale: locale))) }))
        }

        if let genre = genres.first {
            add("genres", .cream, .kicker(Text("Your genre")), .big(genre.name), rows(genres.map { (Text(verbatim: $0.name), $0.count) }),
                change.genre.map { .small(Text("It began with \($0[0]) and turned into \($0[1]).")) })
        }

        if let mood = moods.first {
            add("moods", .mustard, .kicker(Text("Your mood")), .big(moodText(mood.emoji)), rows(moods.map { (Text(verbatim: moodText($0.emoji)), $0.count) }),
                change.mood.map { .small(Text("At first it was mostly \(moodText($0[0])), later \(moodText($0[1])).")) })
        }

        if let busiest {
            add("day", .petrol, .kicker(Text("Your busiest day")), .big((Day.date(busiest.date) ?? .now).formatted(.dateTime.day().month(.wide).locale(locale))),
                .text(Text("\(busiest.count) films and episodes in one day")), .posters(busiest.titles.map { poster($0) }),
                busiest.count >= 5 ? .small(Text("We hope someone brought you food.")) : nil)
        }

        if let streak {
            add("streak", .coral, .kicker(Text("Longest streak")), big("\(streak.days) days"), .text(Text("in a row, from \(day(streak.from)) to \(day(streak.to))")),
                streak.days >= 14 ? .small(Text("Even the popcorn needed a break.")) : nil)
        }

        if let show {
            let long = Int((Double(show.minutes) / 60).rounded())
            add("show", .red, .kicker(Text("Your most-watched show")), .posters([poster(show.title)]), .text(Text(verbatim: show.title.title)),
                .small(joined([Text("\(show.episodes) episodes"), long > 1 ? Text("\(long) hours") : nil])))
        }

        if let longest, films > 1 {
            add("longest", .mustard, .kicker(Text("Your longest film")), .posters([poster(longest.title)]), .text(Text(verbatim: longest.title.title)),
                .small(Text(verbatim: Duration.seconds(longest.minutes * 60).formatted(.units(allowed: [.hours, .minutes], width: .abbreviated).locale(locale)))),
                longest.minutes >= 180 ? .small(Text("Hopefully with a break in the middle.")) : nil)
        }

        if let face = people.first {
            add("people", .cream, .kicker(Text("Familiar faces")), .text(Text("You saw \(face.name) in \(face.titles.count) titles.")),
                .faces(people.map { .init(path: $0.photo, title: $0.name, caption: Text("\($0.titles.count) titles")) }))
        }

        if first.date != last.date {
            add("ends", .petrol, .kicker(so_far ? Text("The first and the latest") : Text("The first and the last")),
                .posters([poster(first.title, day(first.date)), poster(last.title, day(last.date))]))
        }

        if let quote {
            add("quote", .red, .kicker(Text("In your own words")), .text(Text("“\(quote.text)”")), .small(Text("\(quote.title.title), \(day(quote.date))")))
        }

        let facts: [(value: Int, label: Text)] = [(hours, Text("hours")), (films, films == 1 ? Text("film") : Text("films")), (episodes, episodes == 1 ? Text("episode") : Text("episodes")), (streak?.days ?? 0, Text("days in a row"))]
        add("summary", .mustard, name, big("My \(String(year))"), covers.isEmpty ? nil : .posters(covers), .stats(facts.filter { $0.value > 0 }),
            genres.first.map { .small(joined([Text(verbatim: $0.name), moods.first.map { Text(verbatim: moodText($0.emoji)) }])) })
        return slides
    }
}
