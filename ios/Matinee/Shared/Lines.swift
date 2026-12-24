import SwiftUI

extension Card {
    /// "2016 · 1h 56m · Drama · Mystery"
    func facts(_ locale: Locale, genres count: Int = 3) -> String {
        var parts = [String]()
        if let year { parts.append(String(year)) }
        if let runtime, runtime > 0 {
            parts.append(Duration.seconds(runtime * 60).formatted(.units(allowed: [.hours, .minutes], width: .narrow).locale(locale)))
        }
        return (parts + genres.prefix(count)).joined(separator: " · ")
    }
}

/// "S1 E4 · The Letter"
func episodeLine(_ season: Int, _ episode: Int, _ title: String?) -> Text {
    let number = Text("S\(season) E\(episode)")
    guard let title, !title.isEmpty else { return number }
    return Text("\(number) · \(title)")
}

func seasonName(_ n: Int) -> Text { n == 0 ? Text("Specials") : Text("Season \(n)") }

extension Entry {
    /// What of a show it is about: an episode, a season or all of it. Nil for a film.
    var part: Text? {
        guard title.kind == .tv else { return nil }
        guard let season else { return Text("Whole show") }
        guard let episode else { return seasonName(season) }
        return episodeLine(season, episode, episode_title)
    }
}

extension Home.Reason {
    /// Nil for a kind this version doesn't know.
    var line: Text? {
        switch type {
        case "liked": Text("Because you liked \(title ?? "")")
        case "list": Text("On the list “\(name ?? "")”")
        case "listed": Text("On your watchlist")
        default: text.map { Text(verbatim: $0) }
        }
    }
}

struct SectionTitle: View {
    var title: LocalizedStringKey

    init(_ title: LocalizedStringKey) { self.title = title }

    var body: some View {
        Text(title).font(.title2.bold()).accessibilityAddTraits(.isHeader)
    }
}
