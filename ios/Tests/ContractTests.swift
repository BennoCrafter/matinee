import Foundation
@testable import Matinee
import Testing
import UIKit

private let cardJSON = """
{"id":"tv-1","kind":"tv","title":"Undertow","year":null,"poster":null,"runtime":null,"genres":[],"watch":{"source":"x","label":"X","url":null,"logo":null,"mine":false,"type":"stream"},"listed":false,"lists":[],"seen":false}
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
{"lang":"de","scale":"stars","detail":"poster","theme":{"name":null,"mode":"auto","color":"#a3243b"},"services":[8],"watch":[{"source":"jellyfin","on":true}],
 "moods":[{"emoji":"😂","label":"Funny"}],"public":false,"jellyfin":"a1","ai":true,"ai_at":"17:00","chat":true,"chat_diary":true,"chat_available":false,"chat_seen":false,"chat_count":5,"chat_note":"","notify":{"episode":true,"season":true,"rating":false}}
"""

struct Lists {
    @Test func aListComesWithItsTitles() throws {
        let json = """
        {"id":3,"name":"Film club","public":true,"mine":false,"member":true,"people":[{"id":2,"name":"Jo"},{"id":1,"name":"Ben"}],"count":1,"posters":["/a.jpg"],
         "titles":[{"title":\(cardJSON),"added":"2026-12-24"}]}
        """
        let filled = try JSONDecoder().decode(FilledList.self, from: Data(json.utf8))
        #expect(filled.list.people.map(\.name) == ["Jo", "Ben"])
        #expect(filled.titles.map(\.id) == ["tv-1"])
    }
}

struct Decoding {
    @Test func titleIsACardWithMore() throws {
        let extra = """
        ,"original":"","tagline":"","overview":"","backdrop":null,"trailer":{"youtube":"dQw4-_9","name":"Teaser","lang":"en"},"cast":[],"rating":7,"seasons":[{"n":0,"name":"Extras","episodes":2,"aired":2,"seen":0,"rating":null}],"next":null,"offers":[],"entries":[]}
        """
        let title = try JSONDecoder().decode(Title.self, from: Data((cardJSON.trimmingCharacters(in: .whitespacesAndNewlines).dropLast() + extra).utf8))
        #expect(title.card.title == "Undertow")
        #expect(title.rating == 7)
        #expect(title.trailer?.embed?.absoluteString == "https://www.youtube-nocookie.com/embed/dQw4-_9?autoplay=1&playsinline=1&rel=0")
        #expect(title.trailer?.page?.absoluteString == "https://www.youtube.com/watch?v=dQw4-_9")
        #expect(Title.Trailer(youtube: "a\"><script>", name: "").embed == nil)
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
        #expect(hasUnseen(season: 2, seasons: two) && hasUnseen(season: nil, seasons: two) && !hasUnseen(season: 1, seasons: two))
        #expect(!hasUnseen(season: 0, seasons: [season(0, seen: 0)]) && !hasUnseen(season: nil, seasons: [season(0, seen: 0)]))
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
        isClearlyOn(p.control)
        if let seed = OKLCH(hex: hex) {
            // The ends of the range the moving background uses.
            for (light, dark) in [(0.89, 0.16), (0.95, 0.30)] {
                #expect(p.muted.light.contrast(with: seed.with(l: light, maxC: 0.075)) >= 4.5)
                #expect(p.muted.dark.contrast(with: seed.with(l: dark, maxC: 0.08)) >= 4.5)
                #expect(p.accent.light.contrast(with: seed.with(l: light, maxC: 0.075)) >= 4.5)
            }
        }
    }

    /// A switch that is on must not look like one that is off or disabled.
    private func isClearlyOn(_ shade: Palette.Shade) {
        for color in [shade.light, shade.dark] {
            #expect(color.contrast(with: OKLCH(l: 1, c: 0, h: 0)) >= 2.2)
            let rgb = color.rgb
            #expect(rgb.max() - rgb.min() > 0.2)
        }
    }

    @Test func serverThemesKeepTheirExactColours() throws {
        let colors = ##"{"bg": "#eff1f5", "card": "#ffffff", "fg": "#4c4f69", "muted": "#5c5f77", "line": "#ccd0da", "control": "#7c7f93", "accent": "#af3a03", "on_accent": "#ffffff"}"##
        let dark = colors.replacing("#af3a03", with: "#ebbcba")
        let theme = try JSONDecoder().decode(Meta.Theme.self, from: Data("{\"name\": \"x\", \"label\": \"X\", \"light\": \(colors), \"dark\": \(dark)}".utf8))
        let palette = Palette(theme)
        for (shade, hex) in [(palette.background, 0xEFF1F5), (palette.text, 0x4C4F69), (palette.accent, 0xAF3A03)] {
            let rgb = shade.light.rgb * 255
            #expect(abs(rgb.x - Double(hex >> 16)) < 1.5 && abs(rgb.y - Double(hex >> 8 & 255)) < 1.5 && abs(rgb.z - Double(hex & 255)) < 1.5)
        }
        isClearlyOn(palette.control)
        #expect(palette.control.light == palette.accent.light)
        #expect(try JSONDecoder().decode(Look.self, from: JSONEncoder().encode(Look(palette: palette, mode: .dark))).palette == palette)
    }
}

struct PosterSizes {
    @Test func pinch() {
        #expect(PosterSize.step(from: 2, magnification: 1) == 2)
        #expect(PosterSize.step(from: 2, magnification: 1.4) == 3)
        #expect(PosterSize.step(from: 2, magnification: 0.7) == 1)
        #expect(PosterSize.step(from: 2, magnification: 9) == 3)
        #expect(PosterSize.step(from: 2, magnification: 0) == 0)
    }
}

struct Servers {
    @Test func subnet() {
        let hosts = hostsToAsk(address: 0xC0A8_B217, mask: 0xFFFF_FF00)
        #expect(hosts.count == 254 && hosts.first == "192.168.178.1" && hosts.last == "192.168.178.254")
        #expect(hostsToAsk(address: 0x0A00_0517, mask: 0xFFFF_0000).first == "10.0.5.1")
        #expect(hostsToAsk(address: 0x0A00_0005, mask: 0xFFFF_FFFC) == ["10.0.0.5", "10.0.0.6"])
        #expect(hostsToAsk(address: 0x0A00_0005, mask: 0xFFFF_FFFF).isEmpty)
    }

    @Test func typedAddresses() {
        #expect(serverURLs(from: " minibob ").map(\.absoluteString) == ["http://minibob:8017", "https://minibob", "http://minibob"])
        #expect(serverURLs(from: "192.168.1.20:9000/").map(\.absoluteString) == ["http://192.168.1.20:9000"])
        #expect(serverURLs(from: "https://films.example.org").map(\.absoluteString) == ["https://films.example.org"])
        #expect(serverURLs(from: "ftp://minibob").isEmpty && serverURLs(from: " ").isEmpty)
    }

    @Test func onlyMatineeCounts() {
        let url = URL(string: "http://10.0.0.5:8017")!
        #expect(FoundServer(url: url, status: Data(#"{"version": "1", "setup": true, "me": null}"#.utf8))?.setup == true)
        #expect(FoundServer(url: url, status: Data(#"{"version": "1", "setup": false}"#.utf8)) == nil)
        #expect(FoundServer(url: url, status: Data("<html>".utf8)) == nil)
    }
}

struct ChatLines {
    private func line(_ json: String) throws -> Chat.Line { try JSONDecoder().decode(Chat.Line.self, from: Data(json.utf8)) }

    @Test func kinds() throws {
        guard case .step(let step) = try line(#"{"type": "step", "id": 2, "tool": "search", "text": "Looks", "state": "done", "detail": "", "found": 3, "titles": [{"id": "tv-1", "title": "A", "year": null, "poster": null}], "seconds": 1.5}"#)
        else { Issue.record("not a step"); return }
        #expect(step.id == 2 && step.found == 3 && step.titles.count == 1)
        guard case .answer(let answer) = try line(#"{"type": "answer", "text": "Hi", "titles": [], "model": "m", "seconds": 2}"#) else { Issue.record("not an answer"); return }
        #expect(answer.text == "Hi" && answer.model == "m")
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

struct Recaps {
    private let json = """
    {"year":2025,"so_far":false,"films":1,"shows":0,"episodes":0,"minutes":100,"months":[1,0,0,0,0,0,0,0,0,0,0,0],"top":[],"genres":[],"moods":[],
     "change":{"genre":null,"mood":null},"busiest":null,"streak":null,"show":null,"longest":{"title":\(cardJSON),"minutes":100},
     "first":{"title":\(cardJSON),"date":"2025-01-02"},"last":{"title":\(cardJSON),"date":"2025-01-02"},"people":[],"quote":null}
    """

    private func big(_ slide: Slide) -> String? {
        slide.blocks.lazy.compactMap { if case .big(let text) = $0 { text } else { nil } }.first
    }

    @Test func oneFilmIsEnoughAndTheLanguageIsThePersons() throws {
        let recap = try JSONDecoder().decode(Recap.self, from: Data(json.utf8))
        let slides = recap.slides(scale: .stars, moods: [], locale: Locale(identifier: "de"))
        #expect(slides.map(\.id) == ["start", "total", "summary"])
        #expect(slides.map(big) == ["Dein 2025", "2 Stunden", "Mein 2025"])
    }

    @Test func aLongWordGetsSmaller() {
        #expect(SlideView.fitting("2026") > SlideView.fitting("Wissenschaftsdokumentation"))
    }

    @Test func aScreenBecomesAPicture() throws {
        let slide = Slide(id: "streak", tone: .coral, blocks: [.big("16 days"), .months([1, 2], names: ["May", "June"])])
        let image = try #require(try UIImage(data: SlidePicture(slide: slide, images: [:], locale: Locale(identifier: "en"), name: "x.png").png()))
        #expect(image.size.width * image.scale == 1080 && image.size.height * image.scale == 1920)
    }
}
