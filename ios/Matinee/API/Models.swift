import Foundation

// The types of docs/api.md.

nonisolated enum Kind: String, Codable, Sendable {
    case movie, tv
}

nonisolated struct Card: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var kind: Kind
    var title: String
    var year: Int?
    var poster: String?
    var runtime: Int?
    var genres: [String]
    var watch: Offer?
    var listed: Bool
    /// The lists it is on, of those I'm a member of.
    var lists: [Int]
    var seen: Bool
}

nonisolated struct Offer: Codable, Hashable, Sendable {
    enum Kind: String, Codable, Sendable {
        case library, stream, free, rent, buy, search
    }

    var source: String
    var label: String
    var url: String?
    var logo: String?
    var mine: Bool
    var type: Kind
}

nonisolated struct Season: Codable, Hashable, Identifiable, Sendable {
    var n: Int
    var name: String
    var episodes: Int
    var aired: Int
    var seen: Int
    var rating: Int?
    var id: Int { n }
}

nonisolated struct Episode: Codable, Hashable, Identifiable, Sendable {
    var n: Int
    var title: String
    var overview: String
    var air: String?
    var runtime: Int?
    var still: String?
    var aired: Bool
    var seen: Bool
    var id: Int { n }
}

nonisolated struct Title: Decodable, Sendable {
    struct Person: Decodable, Hashable, Sendable {
        var name: String
        var role: String
        var photo: String?
    }

    struct Next: Decodable, Hashable, Sendable {
        var season: Int
        var episode: Int
        var title: String
    }

    struct Trailer: Decodable, Hashable, Identifiable, Sendable {
        var youtube: String
        var name: String
        var id: String { youtube }

        /// The id ends up in a web page, so nothing but an id gets through.
        var embed: URL? {
            guard youtube.wholeMatch(of: /[\w-]+/.asciiOnlyWordCharacters()) != nil else { return nil }
            return URL(string: "https://www.youtube-nocookie.com/embed/\(youtube)?autoplay=1&playsinline=1&rel=0")
        }

        var page: URL? { embed == nil ? nil : URL(string: "https://www.youtube.com/watch?v=\(youtube)") }
    }

    var card: Card
    var original: String
    var tagline: String
    var overview: String
    var backdrop: String?
    var trailer: Trailer?
    var cast: [Person]
    var rating: Int?
    var seasons: [Season]
    var next: Next?
    var offers: [Offer]
    var entries: [Entry]

    enum CodingKeys: String, CodingKey {
        case original, tagline, overview, backdrop, trailer, cast, rating, seasons, next, offers, entries
    }
}

extension Title {
    nonisolated init(from decoder: any Decoder) throws {
        card = try Card(from: decoder)
        let c = try decoder.container(keyedBy: CodingKeys.self)
        original = try c.decode(String.self, forKey: .original)
        tagline = try c.decode(String.self, forKey: .tagline)
        overview = try c.decode(String.self, forKey: .overview)
        backdrop = try c.decodeIfPresent(String.self, forKey: .backdrop)
        trailer = try c.decodeIfPresent(Trailer.self, forKey: .trailer)
        cast = try c.decode([Person].self, forKey: .cast)
        rating = try c.decodeIfPresent(Int.self, forKey: .rating)
        seasons = try c.decode([Season].self, forKey: .seasons)
        next = try c.decodeIfPresent(Next.self, forKey: .next)
        offers = try c.decode([Offer].self, forKey: .offers)
        entries = try c.decode([Entry].self, forKey: .entries)
    }
}

nonisolated struct Entry: Codable, Hashable, Identifiable, Sendable {
    var id: Int
    var title: Card
    var season: Int?
    var episode: Int?
    var episode_title: String?
    var date: String?
    var rating: Int?
    var moods: [String]
    var note: String
    var tags: [String]
    var fields: [String: String]
    var source: String

    /// Deleting it would lose something the person typed or rated.
    var hasDetails: Bool {
        rating != nil || !moods.isEmpty || !note.isEmpty || !tags.isEmpty || fields.values.contains { !$0.isEmpty }
    }
}

/// What the form for logging starts with; nothing of it is in the diary yet.
nonisolated struct NewEntry: Identifiable, Sendable {
    let id = UUID()
    var entry: Entry
    /// Marks every aired episode of the season or show too. Nil when there are none left to mark.
    var whole: Bool?

    init(_ card: Card, season: Int? = nil, episode: Int? = nil, episodeTitle: String? = nil, date: String? = Day.text(.now), whole: Bool? = nil) {
        entry = Entry(
            id: 0, title: card, season: season, episode: episode, episode_title: episodeTitle, date: date, rating: nil, moods: [], note: "", tags: [],
            fields: [:], source: "manual")
        self.whole = whole
    }
}

nonisolated struct Settings: Codable, Equatable, Sendable {
    enum Scale: String, Codable, Sendable { case stars, ten }
    enum Detail: String, Codable, Sendable { case poster, stage, compact }

    struct Theme: Codable, Equatable, Sendable {
        enum Mode: String, Codable, Sendable { case auto, light, dark }

        /// One of `Meta.themes`; wins over the colour.
        var name: String?
        var mode = Mode.auto
        var color: String?

        // Swift leaves nil out, but the server needs the nulls to go back to neutral.
        func encode(to encoder: any Encoder) throws {
            var c = encoder.container(keyedBy: CodingKeys.self)
            try c.encode(name, forKey: .name)
            try c.encode(mode, forKey: .mode)
            try c.encode(color, forKey: .color)
        }
    }

    struct Source: Codable, Hashable, Identifiable, Sendable {
        var source: String
        var on: Bool
        var id: String { source }
    }

    struct Mood: Codable, Hashable, Sendable {
        var emoji: String
        var label: String
    }

    var lang: String
    var scale: Scale
    var detail: Detail
    var theme: Theme
    var services: [Int]
    var watch: [Source]
    var moods: [Mood]
    var `public`: Bool
    var jellyfin: String?
    var ai: Bool
    /// When it picks for tonight every day, like "17:00" on the server's clock.
    var ai_at: String
    var chat: Bool
    var chat_diary: Bool
    var chat_available: Bool
    var chat_seen: Bool
    var chat_count: Int
    var chat_note: String
    var notify: Notify

    struct Notify: Codable, Equatable, Sendable {
        var episode: Bool
        var season: Bool
        var rating: Bool
    }
}

nonisolated struct Me: Codable, Equatable, Sendable {
    var id: Int
    var name: String
    /// The whole path on the server.
    var picture: String?
    var admin: Bool
    var settings: Settings
}

nonisolated struct Status: Codable, Sendable {
    var version: String
    var setup: Bool
    var me: Me?
}

nonisolated struct Login: Decodable, Sendable {
    var token: String
    var me: Me
}

nonisolated struct Person: Decodable, Hashable, Identifiable, Sendable {
    var id: Int
    var name: String
    var picture: String?
    var admin: Bool
    var `public`: Bool
}

nonisolated struct Home: Decodable, Sendable {
    struct Next: Decodable, Identifiable, Sendable {
        var title: Card
        var season: Int
        var episode: Int
        var episode_title: String
        var left: Int
        var id: String { title.id }
    }

    struct Reason: Decodable, Sendable {
        var type: String
        var title: String?
        var name: String?
        var text: String?
    }

    struct Pick: Decodable, Identifiable, Sendable {
        var title: Card
        var reason: Reason
        var id: String { title.id }
    }

    var next: [Next]
    var tonight: [Pick]
    var can_choose: Bool
    var recent: [Entry]
}

nonisolated struct Year: Decodable, Sendable {
    var year: Int
    /// Entries by `YYYY-MM-DD`.
    var days: [String: Int]
    /// Every year with a dated entry.
    var years: [Int]
}

nonisolated struct Recap: Decodable, Sendable {
    struct Rated: Decodable, Sendable {
        var title: Card
        var rating: Int
    }

    struct Genre: Decodable, Sendable {
        var name: String
        var count: Int
    }

    struct Mood: Decodable, Sendable {
        var emoji: String
        var count: Int
    }

    /// The favourites of the first and the second half, nil when they stayed the same.
    struct Change: Decodable, Sendable {
        var genre: [String]?
        var mood: [String]?
    }

    struct Busiest: Decodable, Sendable {
        var date: String
        var count: Int
        var titles: [Card]
    }

    struct Streak: Decodable, Sendable {
        var days: Int
        var from: String
        var to: String
    }

    struct Show: Decodable, Sendable {
        var title: Card
        var episodes: Int
        var minutes: Int
    }

    struct Film: Decodable, Sendable {
        var title: Card
        var minutes: Int
    }

    struct Dated: Decodable, Sendable {
        var title: Card
        var date: String
    }

    struct Face: Decodable, Sendable {
        var name: String
        var photo: String?
        var titles: [String]
    }

    struct Quote: Decodable, Sendable {
        var text: String
        var title: Card
        var date: String
    }

    var year: Int
    var so_far: Bool
    var films: Int
    var shows: Int
    var episodes: Int
    var minutes: Int
    var months: [Int]
    var top: [Rated]
    var genres: [Genre]
    var moods: [Mood]
    var change: Change
    var busiest: Busiest?
    var streak: Streak?
    var show: Show?
    var longest: Film?
    var first: Dated
    var last: Dated
    var people: [Face]
    var quote: Quote?
}

/// The music of a recap.
nonisolated struct Tracks: Decodable, Sendable {
    var tracks: Int
}

nonisolated struct Saved: Decodable, Identifiable, Sendable {
    var title: Card
    var added: String
    var id: String { title.id }
}

nonisolated struct NamedList: Decodable, Hashable, Identifiable, Sendable {
    struct Member: Decodable, Hashable, Sendable {
        var id: Int
        var name: String
    }

    var id: Int
    var name: String
    /// Everyone in the household may look at it.
    var `public`: Bool
    /// I made it.
    var mine: Bool
    var member: Bool
    var people: [Member]
    var count: Int
    var posters: [String]
}

nonisolated struct FilledList: Decodable, Sendable {
    var list: NamedList
    var titles: [Saved]

    private enum CodingKeys: CodingKey { case titles }

    init(from decoder: any Decoder) throws {
        list = try NamedList(from: decoder)
        titles = try decoder.container(keyedBy: CodingKeys.self).decode([Saved].self, forKey: .titles)
    }
}

nonisolated struct DiaryPage: Decodable, Sendable {
    var entries: [Entry]
    var next: String?
}

nonisolated struct Logged: Decodable, Sendable {
    var entry: Entry
    var missed: Int
}

nonisolated struct Rated: Decodable, Sendable {
    var entry: Entry
}

nonisolated struct Meta: Decodable, Sendable {
    struct Field: Decodable, Identifiable, Sendable {
        var key: String
        var label: String
        var suggest: [String]
        var id: String { key }
    }

    struct Source: Decodable, Sendable {
        var source: String
        var label: String
        var description: String
        var ready: Bool
    }

    struct Provider: Decodable, Identifiable, Sendable {
        var id: Int
        var name: String
        var logo: String?
    }

    struct Theme: Decodable, Identifiable, Sendable {
        struct Colors: Decodable, Sendable {
            var bg, card, fg, muted, line, accent, on_accent: String
        }

        var name: String
        var label: String
        var light: Colors
        var dark: Colors
        var id: String { name }
    }

    var fields: [Field]
    var themes: [Theme]
    var sources: [Source]
    var providers: [Provider]
    var region: String
    var notifier: Bool
    var llm: Bool
}

/// Something a language model does: answer in the chat, pick the suggestions, search by meaning.
nonisolated enum AIJob: String { case chat, picks, embed }

/// The household's language models, as an admin sets them up.
nonisolated struct AISetup: Decodable, Sendable {
    struct Preset: Decodable, Identifiable, Sendable {
        var name: String
        var label: String
        var url: String
        var needs_key: Bool
        var key_url: String?
        var local: Bool
        var id: String { name }
    }

    struct Provider: Decodable, Identifiable, Sendable {
        var id: String
        var url: String
        var has_key: Bool
        /// Not the one from the server's environment.
        var removable: Bool
    }

    /// Both are empty when nobody does it.
    struct Job: Decodable, Sendable {
        var provider: String
        var model: String
    }

    struct Jobs: Decodable, Sendable {
        var chat: Job
        var picks: Job
        var embed: Job

        subscript(job: AIJob) -> Job {
            switch job {
            case .chat: chat
            case .picks: picks
            case .embed: embed
            }
        }
    }

    struct Search: Decodable, Sendable {
        var known: Int
        var total: Int
        var building: Bool
    }

    struct Model: Decodable, Identifiable, Sendable {
        var name: String
        var size: String?
        var chat: Bool
        var embed: Bool
        var id: String { name }
    }

    var enabled: Bool
    var timeout: Int
    var presets: [Preset]
    var providers: [Provider]
    var jobs: Jobs
    var search: Search

    /// A local provider may have moved to another host, but keeps its port.
    func preset(for url: String) -> Preset? {
        let here = URLComponents(string: url)
        return presets.first { preset in
            let known = URLComponents(string: preset.url)
            return known?.host == here?.host && known?.port == here?.port || (preset.local && here?.port != nil && known?.port == here?.port)
        }
    }

    func host(_ url: String) -> String {
        guard let parts = URLComponents(string: url), let host = parts.host else { return url }
        return parts.port.map { "\(host):\($0)" } ?? host
    }

    /// What people call a server: the preset's name, or else its host.
    func label(_ url: String) -> String { preset(for: url)?.label ?? host(url) }

    /// The label, with the host when several share it.
    func name(of provider: String) -> String {
        guard let url = providers.first(where: { $0.id == provider })?.url else { return "" }
        return providers.count { label($0.url) == label(url) } > 1 ? "\(label(url)) (\(host(url)))" : label(url)
    }
}

nonisolated struct Plugin: Decodable, Identifiable, Sendable {
    struct Option: Decodable, Identifiable, Sendable {
        var key: String
        var label: String
        var hint: String
        var secret: Bool
        var value: String
        var set: Bool
        var id: String { key }
    }

    var ref: String
    var label: String
    var description: String
    var switchable: Bool
    var enabled: Bool
    var options: [Option]
    var id: String { ref }
}

nonisolated struct ImportState: Decodable, Sendable {
    var running: Bool
    var done: Int
    var total: Int
    var added: Int
    var skipped: Int
    var listed: Int
    var missing: [String]
    var error: String?
}

nonisolated struct JellyfinAccount: Decodable, Identifiable, Sendable {
    var id: String
    var name: String
}

nonisolated struct AccessToken: Decodable, Identifiable, Sendable {
    var id: Int
    var name: String
    var created: String
}

nonisolated struct NewToken: Decodable, Identifiable, Sendable {
    var token: String
    var url: String
    var id: String { token }
    var command: String { "claude mcp add --transport http matinee \(url) --header \"Authorization: Bearer \(token)\"" }
}
