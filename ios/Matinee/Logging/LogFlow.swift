import SwiftUI

/// Logging a film, an episode, a season or a whole show, with the questions the contract asks for.
@Observable
final class LogFlow {
    struct Target {
        var card: Card
        var season: Int?
        var episode: Int?
    }

    struct Losing {
        var target: Target
        var count: Int
    }

    var earlier: Target?
    /// A season or show with unseen episodes in it.
    var whole: Target?
    var losing: Losing?
    var failure: Failure?
    private(set) var busy = false
    /// Shown as done from the tap on, until the page has loaded again.
    private(set) var justDone = false
    private(set) var successes = 0

    func log(_ target: Target, earlierUnseen: Bool = false, in session: Session) {
        if earlierUnseen { earlier = target } else { save(target, in: session) }
    }

    /// One season, or the whole show without `season`.
    func logWhole(_ card: Card, season: Int? = nil, of seasons: [Season], in session: Session) {
        let target = Target(card: card, season: season)
        if hasUnseen(season: season, seasons: seasons) { whole = target } else { save(target, in: session) }
    }

    /// From a list, where a show's next episode isn't known yet.
    func logNext(_ card: Card, in session: Session) {
        guard card.kind == .tv else { return save(Target(card: card), in: session) }
        run { [self] in
            let title: Title = try await session.get("titles/\(card.id)")
            guard let next = title.next else { throw APIError(status: 0, message: "There is no aired episode left to watch") }
            let target = Target(card: card, season: next.season, episode: next.episode)
            if hasEarlierUnseen(season: next.season, episode: next.episode, seasons: title.seasons, episodes: nil) {
                earlier = target
            } else {
                try await send(target, previous: false, in: session)
            }
        } retry: { [self] in logNext(card, in: session) }
    }

    func save(_ target: Target, previous: Bool = false, in session: Session) {
        run { [self] in
            try await send(target, previous: previous, in: session)
        } retry: { [self] in save(target, previous: previous, in: session) }
    }

    private func send(_ target: Target, previous: Bool, in session: Session) async throws {
        var body: [String: Any] = ["title": target.card.id, "date": Day.text(.now)]
        if let season = target.season { body["season"] = season }
        if let episode = target.episode { body["episode"] = episode }
        if previous { body["previous"] = true }
        withAnimation { justDone = true }
        let logged: Logged = try await session.post("log", body)
        successes += 1
        session.chat.replace(logged.entry.title)
        session.revision += 1
        // Leaves the check mark its moment before the sheet covers it.
        try? await Task.sleep(for: .milliseconds(350))
        if target.episode != nil { session.justLogged = logged.entry.id }
        session.editing = logged.entry
    }

    /// Without `episode` it is the whole season.
    func setSeen(_ target: Target, _ seen: Bool, force: Bool = false, in session: Session) {
        run { [self] in
            var body: [String: Any] = ["title": target.card.id, "season": target.season ?? 1, "seen": seen]
            if let episode = target.episode { body["episode"] = episode }
            if force { body["force"] = true }
            do {
                try await session.post("seen", body)
                successes += 1
                session.revision += 1
            } catch let error as APIError where error.status == 409 && !force {
                losing = Losing(target: target, count: error.loses ?? 1)
            }
        } retry: { [self] in setSeen(target, seen, force: force, in: session) }
    }

    func setListed(_ card: Card, _ on: Bool, in session: Session) {
        var changed = card
        changed.listed = on
        list(changed, "watchlist", on, in: session)
    }

    func put(_ card: Card, on list: NamedList, _ on: Bool, in session: Session) {
        var changed = card
        changed.lists.removeAll { $0 == list.id }
        if on { changed.lists.append(list.id) }
        self.list(changed, "lists/\(list.id)/titles", on, in: session)
    }

    private func list(_ changed: Card, _ path: String, _ on: Bool, in session: Session) {
        run { [self] in
            try await session.post(path, ["title": changed.id, "on": on])
            successes += 1
            session.chat.replace(changed)
            session.revision += 1
        } retry: { [self] in list(changed, path, on, in: session) }
    }

    private func run(_ work: @escaping () async throws -> Void, retry: @escaping () -> Void) {
        guard !busy else { return }
        busy = true
        Task {
            do { try await work() } catch {
                if !error.isCancellation { failure = Failure(error, retry: retry) }
            }
            busy = false
            withAnimation { justDone = false }
        }
    }
}

/// Whether aired episodes before this one are unseen. Specials don't count as earlier.
nonisolated func hasEarlierUnseen(season: Int, episode: Int, seasons: [Season], episodes: [Episode]?) -> Bool {
    if season > 0, seasons.contains(where: { $0.n > 0 && $0.n < season && $0.seen < $0.aired }) { return true }
    if let episodes { return episodes.contains { $0.n < episode && $0.aired && !$0.seen } }
    guard let current = seasons.first(where: { $0.n == season }) else { return false }
    return current.seen < min(episode - 1, current.aired)
}

/// Whether aired episodes of a season, or of the whole show, are unseen. Specials never count.
nonisolated func hasUnseen(season: Int?, seasons: [Season]) -> Bool {
    seasons.contains { $0.n > 0 && (season == nil || $0.n == season) && $0.seen < $0.aired }
}

extension View {
    /// Belongs on the control that was tapped: the dialogs grow out of it.
    func logDialogs(_ flow: LogFlow) -> some View { modifier(LogDialogs(flow: flow)) }
}

private struct LogDialogs: ViewModifier {
    @Bindable var flow: LogFlow
    @Environment(Session.self) private var session

    func body(content: Content) -> some View {
        content
            .confirmationDialog("Mark the earlier episodes as seen too?", item: $flow.earlier, titleVisibility: .visible) { target in
                Button("All up to here") { flow.save(target, previous: true, in: session) }
                Button("Only this one") { flow.save(target, in: session) }
                Button("Cancel", role: .cancel) {}
            }
            .confirmationDialog("Mark all episodes as seen too?", item: $flow.whole, titleVisibility: .visible) { target in
                Button("Mark all") { flow.save(target, previous: true, in: session) }
                Button("Only the entry") { flow.save(target, in: session) }
                Button("Cancel", role: .cancel) {}
            }
            .confirmationDialog("Mark as unseen?", item: $flow.losing, titleVisibility: .visible) { losing in
                Button("Mark as unseen and delete", role: .destructive) {
                    flow.setSeen(losing.target, false, force: true, in: session)
                }
                Button("Cancel", role: .cancel) {}
            } message: { losing in
                Text("This deletes \(losing.count) diary entries with your ratings, moods or notes.")
            }
            .failureAlert($flow.failure)
            .sensoryFeedback(.success, trigger: flow.successes)
    }
}

/// One tap and it is in the diary. A check mark only ever means seen, so an unseen one shows a plus.
struct LogButton: View {
    var label: Text
    var symbol = "plus.circle"
    var seen = false
    var flow: LogFlow
    var action: () -> Void
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        Button(action: action) {
            Image(systemName: seen || flow.justDone ? "checkmark.circle.fill" : symbol)
                .font(.system(size: 32, weight: .medium))
                .foregroundStyle(.tint)
                .contentTransition(reduceMotion ? .opacity : .symbolEffect(.replace))
                .symbolEffect(.bounce, options: .nonRepeating, value: reduceMotion ? 0 : flow.successes)
                .frame(minWidth: 48, minHeight: 48)
                .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
        .accessibilityAddTraits(seen ? .isSelected : [])
        .logDialogs(flow)
    }
}

/// Logs a film, or the next episode of a show, straight from a list row.
struct QuickLogButton: View {
    var card: Card
    @Environment(Session.self) private var session
    @State private var flow = LogFlow()

    var body: some View {
        if card.seen {
            Menu {
                if card.kind == .movie { Button("Log again", systemImage: "plus") { flow.logNext(card, in: session) } }
                else { Text("You have seen every aired episode") }
            } label: {
                Image(systemName: "checkmark.circle.fill").font(.system(size: 32, weight: .medium)).foregroundStyle(.tint)
                    .frame(minWidth: 48, minHeight: 48)
            }
            .accessibilityLabel("\(card.title): seen")
            .logDialogs(flow)
        } else {
            LogButton(label: card.kind == .movie ? Text("Log \(card.title)") : Text("Log the next episode of \(card.title)"), flow: flow) {
                flow.logNext(card, in: session)
            }
        }
    }
}
