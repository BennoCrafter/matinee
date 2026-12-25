import SwiftUI

/// What the search in the settings finds, and the page it is on.
struct SettingsHit: Identifiable {
    let label: LocalizedStringResource
    let place: LocalizedStringResource?
    let page: AnyView
    var id: String { "\(place?.key ?? "") \(label.key)" }

    /// Those with all the words, a match in the name before one in the place.
    static func find(_ text: String, in all: [SettingsHit], _ locale: Locale) -> [SettingsHit] {
        let words = text.split(separator: " ")
        let has = { (text: String) in words.allSatisfy { text.localizedStandardContains($0) } }
        let name = { (hit: SettingsHit) in localized(hit.label.key, locale) }
        let named = all.filter { has(name($0)) }
        let ids = Set(named.map(\.id))
        return named + all.filter { hit in !ids.contains(hit.id) && has(name(hit) + " " + (hit.place.map { localized($0.key, locale) } ?? "")) }
    }

    static func all(admin: Bool, close: @escaping () -> Void) -> [SettingsHit] {
        var hits: [SettingsHit] = []
        func add(_ place: LocalizedStringResource, _ page: some View, _ labels: [LocalizedStringResource]) {
            hits += labels.map { SettingsHit(label: $0, place: place, page: AnyView(page)) }
        }
        func section(_ label: LocalizedStringResource, _ page: some View, _ labels: [LocalizedStringResource] = []) {
            hits.append(SettingsHit(label: label, place: nil, page: AnyView(page)))
            add(label, page, labels)
        }
        section("Profile picture", SettingsForm("Profile picture") { PictureSection() })
        section("Appearance", AppearancePage(), ["Language"])
        add("Appearance", ThemePage(), ["Theme", "Own colour"])
        add("Appearance", LayoutPage(), ["Title page"])
        section("Diary", DiarySettingsPage(), ["Ratings", "Others may read my diary"])
        add("Diary", MoodsPage(), ["Moods"])
        add("Diary", ImportPage(), ["Import from Letterboxd"])
        section("Streaming", StreamingPage(), ["Jellyfin"])
        add("Streaming", ServicesPage(), ["Streaming services"])
        add("Streaming", SourcesPage(), ["Where to look first"])
        section("AI", AIPage(), admin ? ["Use AI in matinee", "How long an answer may take", "Add a provider"] : [])
        add("AI", ChatSettingsPage(), ["Chat and suggestions", "Pick for you", "Show the chat button", "Read my diary", "Only what I can watch now", "Also what I have seen"])
        add("AI", TokensPage(), ["Access for Claude"])
        section("Notifications", NotificationsPage(), ["A new episode is out", "A new season is announced", "Something from Jellyfin has no rating"])
        section("Account", AccountPage(close: close), ["Server", "Sign out"])
        add("Account", PasswordPage(), ["Change password"])
        if admin {
            section("People", PeoplePage(), ["Add a person"])
            section("Plugins", PluginsPage())
        }
        return hits
    }
}
