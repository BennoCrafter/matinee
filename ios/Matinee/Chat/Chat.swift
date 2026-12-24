import Foundation
import Observation
import SwiftUI

/// The conversation with the household's language model. Lives as long as the app runs.
@Observable
final class Chat {
    nonisolated struct Pick: Decodable, Identifiable, Sendable {
        var title: Card
        var reason: String
        var id: String { title.id }
    }

    struct Message: Identifiable {
        let id = UUID()
        var mine: Bool
        var text: String
        var picks: [Pick] = []

        var body: [String: Any] {
            mine ? ["role": "user", "text": text] : ["role": "assistant", "text": text, "titles": picks.map(\.id)]
        }
    }

    /// One line of the answer.
    nonisolated struct Line: Decodable, Sendable {
        var type: String
        var text: String?
        var error: String?
        var titles: [Pick]?
    }

    private(set) var messages: [Message] = []
    /// What the model is doing right now.
    private(set) var status: String?
    private(set) var failure: Failure?
    private(set) var isAsking = false
    /// Its sheet is in front of the tabs.
    var isOpen = false
    @ObservationIgnored private var task: Task<Void, Never>?

    /// The last question has no answer, because of an error or the stop button.
    var isUnanswered: Bool { !isAsking && messages.last?.mine == true }

    func ask(_ text: String, in session: Session) {
        messages.append(Message(mine: true, text: text))
        askAgain(in: session)
    }

    func askAgain(in session: Session) {
        guard !isAsking, messages.last?.mine == true else { return }
        isAsking = true
        failure = nil
        status = nil
        task = Task {
            do {
                // The server reads no more than this.
                let answer = try await answer(to: messages.suffix(12).map(\.body), in: session)
                try Task.checkCancellation()
                messages.append(answer)
                AccessibilityNotification.Announcement(answer.text).post()
            } catch {
                // A stopped question may already have made room for the next one.
                guard !Task.isCancelled else { return }
                failure = Failure(error)
            }
            isAsking = false
        }
    }

    private func answer(to messages: [[String: Any]], in session: Session) async throws -> Message {
        for try await text in try await session.lines("chat", ["messages": messages]) where !text.isEmpty {
            let line = try JSONDecoder().decode(Line.self, from: Data(text.utf8))
            switch line.type {
            case "answer": return Message(mine: false, text: line.text ?? "", picks: line.titles ?? [])
            case "error": throw APIError(status: 502, message: line.error ?? "Something went wrong")
            case "status": if !Task.isCancelled { status = line.text }
            default: break
            }
        }
        // The connection ended before the answer.
        throw URLError(.networkConnectionLost)
    }

    func stop() {
        task?.cancel()
        isAsking = false
    }

    func reset() {
        stop()
        messages = []
        failure = nil
    }

    /// Keeps the buttons of a title in step with what was just logged or saved.
    func replace(_ card: Card) {
        for m in messages.indices {
            for p in messages[m].picks.indices where messages[m].picks[p].id == card.id { messages[m].picks[p].title = card }
        }
    }
}
