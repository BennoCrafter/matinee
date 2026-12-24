import Foundation
@testable import Matinee
import Testing

private let cardJSON = """
{"id":"tv-1","kind":"tv","title":"Undertow","year":null,"poster":null,"runtime":null,"genres":[],"watch":{"source":"x","label":"X","url":null,"logo":null,"mine":false,"type":"hologram"},"listed":false,"shared":false,"seen":false}
"""

private func entry(_ id: Int, _ title: String, _ date: String?, episode: Int? = nil, rating: Int? = nil) throws -> Entry {
    let card = cardJSON.replacingOccurrences(of: "tv-1", with: title)
    let json = """
    {"id":\(id),"title":\(card),"season":\(episode == nil ? "null" : "1"),"episode":\(episode.map(String.init) ?? "null"),"episode_title":null,
     "date":\(date.map { "\"\($0)\"" } ?? "null"),"rating":\(rating.map(String.init) ?? "null"),"moods":[],"note":"","tags":[],"fields":{"who":""},"source":"claude"}
    """
    return try JSONDecoder().decode(Entry.self, from: Data(json.utf8))
}

private let settingsJSON = """
{"lang":"de","scale":"stars","detail":"poster","theme":{"color":"#a3243b"},"services":[8],"watch":[{"source":"jellyfin","on":true}],
 "moods":[{"emoji":"😂","label":"Funny"}],"public":false,"jellyfin":"a1","notify":{"episode":true,"season":true,"rating":false}}
"""

struct Decoding {
    @Test func titleIsACardWithMore() throws {
        let extra = """
        ,"original":"","tagline":"","overview":"","backdrop":null,"cast":[],"rating":7,"seasons":[{"n":0,"name":"Extras","episodes":2,"aired":2,"seen":0,"rating":null}],"next":null,"offers":[],"entries":[]}
        """
        let title = try JSONDecoder().decode(Title.self, from: Data((cardJSON.trimmingCharacters(in: .whitespacesAndNewlines).dropLast() + extra).utf8))
        #expect(title.card.title == "Undertow")
        #expect(title.rating == 7)
        #expect(title.card.watch?.type == .unknown)
    }

    @Test func emptyFieldsAreNothingToLose() throws {
        #expect(try !entry(1, "tv-1", nil).hasDetails)
        #expect(try entry(1, "tv-1", nil, rating: 1).hasDetails)
    }

    @Test func onlyChangedSettingsAreSentAndNilAsNull() throws {
        let old = try JSONDecoder().decode(Settings.self, from: Data(settingsJSON.utf8))
        var new = old
        #expect(try changedKeys(from: old, to: new).isEmpty)
        new.theme.color = nil
        new.jellyfin = nil
        let changed = try changedKeys(from: old, to: new)
        #expect(Set(changed.keys) == ["theme", "jellyfin"])
        #expect((changed["theme"] as? [String: Any])?["color"] is NSNull)
        #expect(changed["jellyfin"] is NSNull)
    }

    @Test(arguments: [
        ("minibob:8017", "http://minibob:8017"), (" http://minibob:8017/ ", "http://minibob:8017"),
        ("matinee.example.org", "http://matinee.example.org"), ("https://a.b/", "https://a.b"), ("ftp://a.b", nil), ("", nil),
    ])
    func addresses(typed: String, expected: String?) {
        #expect(serverURL(from: typed)?.absoluteString == expected)
    }
}

struct Diary {
    @Test func episodesOfADayAreOneItem() throws {
        let days = try diaryDays([
            entry(6, "tv-1", "2026-12-24", episode: 3), entry(5, "movie-1", "2026-12-24"), entry(4, "tv-1", "2026-12-24", episode: 2),
            entry(3, "tv-1", "2026-12-23", episode: 1), entry(2, "movie-1", nil), entry(1, "tv-1", nil, episode: 1),
        ])
        #expect(days.map(\.date) == ["2026-12-24", "2026-12-23", nil])
        #expect(days[0].items.map { $0.entries.map(\.id) } == [[6, 4], [5]])
        #expect(days[2].items.count == 2)
    }

    @Test func months() {
        let february = Month(Day.date("2028-02-10")!)
        #expect(february.days == 29)
        #expect(february.leading(firstWeekday: 2) == 1) // 1 February 2028 is a Tuesday
        #expect(february.leading(firstWeekday: 1) == 2)
        #expect(february.adding(-2).key == "2027-12")
        #expect(Day.text(Day.date("2026-03-29")!) == "2026-03-29")
        #expect(Day.date("soon") == nil)
    }
}

struct Progress {
    private func season(_ n: Int, seen: Int, aired: Int = 8) -> Season {
        Season(n: n, name: "", episodes: 8, aired: aired, seen: seen, rating: nil)
    }

    private func episode(_ n: Int, seen: Bool, aired: Bool = true) -> Episode {
        Episode(n: n, title: "", overview: "", air: nil, runtime: nil, still: nil, aired: aired, seen: seen)
    }

    @Test func asksOnlyForEarlierAiredEpisodes() {
        let two = [season(0, seen: 0), season(1, seen: 8), season(2, seen: 1)]
        #expect(!hasEarlierUnseen(season: 2, episode: 2, seasons: two, episodes: [episode(1, seen: true), episode(2, seen: false)]))
        #expect(hasEarlierUnseen(season: 2, episode: 3, seasons: two, episodes: [episode(1, seen: true), episode(2, seen: false), episode(3, seen: false)]))
        #expect(hasEarlierUnseen(season: 2, episode: 2, seasons: [season(1, seen: 7), season(2, seen: 1)], episodes: []))
        #expect(!hasEarlierUnseen(season: 2, episode: 2, seasons: two, episodes: nil))
        #expect(hasEarlierUnseen(season: 2, episode: 4, seasons: two, episodes: nil))
        #expect(!hasEarlierUnseen(season: 0, episode: 1, seasons: [season(0, seen: 0), season(1, seen: 0)], episodes: nil))
    }
}

struct Ratings {
    @Test func numbers() {
        let german = Locale(identifier: "de")
        #expect(Settings.Scale.stars.number(7, locale: german) == "3,5")
        #expect(Settings.Scale.stars.number(8, locale: german) == "4")
        #expect(Settings.Scale.ten.number(7, locale: german) == "7")
    }

    @Test func fingerPosition() {
        #expect(Settings.Scale.rating(at: -5, width: 200) == 1)
        #expect(Settings.Scale.rating(at: 19, width: 200) == 1)
        #expect(Settings.Scale.rating(at: 30, width: 200) == 2)
        #expect(Settings.Scale.rating(at: 500, width: 200) == 10)
    }
}

struct Themes {
    /// WCAG AA for text on every surface, for the presets and the harshest colours a poster can have.
    @Test(arguments: Palette.presets + ["", "#ff0000", "#00ff00", "#0000ff", "#ffff00", "#ff00ff", "#000000", "#ffffff"])
    func textIsReadable(hex: String) {
        let p = Palette(hex: hex)
        for surface in [p.background, p.card] {
            for text in [p.text, p.muted, p.accent] {
                #expect(text.light.contrast(with: surface.light) >= 4.5)
                #expect(text.dark.contrast(with: surface.dark) >= 4.5)
            }
        }
        #expect(p.onAccent.light.contrast(with: p.accent.light) >= 4.5)
        #expect(p.onAccent.dark.contrast(with: p.accent.dark) >= 4.5)
        if let seed = OKLCH(hex: hex) {
            // The ends of the range the moving background uses.
            for (light, dark) in [(0.89, 0.16), (0.95, 0.30)] {
                #expect(p.muted.light.contrast(with: seed.with(l: light, maxC: 0.075)) >= 4.5)
                #expect(p.muted.dark.contrast(with: seed.with(l: dark, maxC: 0.08)) >= 4.5)
                #expect(p.accent.light.contrast(with: seed.with(l: light, maxC: 0.075)) >= 4.5)
            }
        }
    }
}

struct Offers {
    private func offer(_ label: String, _ type: Offer.Kind) -> Offer {
        Offer(source: "", label: label, url: nil, logo: nil, mine: false, type: type)
    }

    @Test func searchIsNeverFolded() {
        let all = [offer("A", .stream), offer("B", .rent), offer("C", .buy), offer("D", .buy), offer("magpie", .search)]
        #expect(foldedOffers(all, all: false).shown.map(\.label) == ["B", "C", "magpie"])
        #expect(foldedOffers(all, all: false).folded == 1)
        #expect(foldedOffers(all, all: true).folded == 0)
        #expect(foldedOffers([all[4]], all: false).shown.isEmpty)
    }
}
