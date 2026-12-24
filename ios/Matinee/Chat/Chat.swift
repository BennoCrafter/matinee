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
        var steps: [Step] = []
        var model: String?
        var seconds: Double?

        var body: [String: Any] {
            mine ? ["role": "user", "text": text] : ["role": "assistant", "text": text, "titles": picks.map(\.id)]
        }
    }

    /// One thing the model does to find an answer.
    nonisolated struct Step: Decodable, Equatable, Identifiable, Sendable {
        struct Found: Decodable, Equatable, Identifiable, Sendable {
            var id: String
            var title: String
            var poster: String?
        }

        var id: Int
        var text: String
        var state: String
        var detail: String
        var found: Int?
        var titles: [Found]
    }

    nonisolated struct Answer: Decodable, Sendable {
        var text: String
        var titles: [Pick]
        var model: String
        var seconds: Double
    }

    /// One line of the stream.
    nonisolated enum Line: Decodable, Sendable {
        case step(Step), answer(Answer), error(String)

        private enum Key: CodingKey { case type, error }

        init(from decoder: any Decoder) throws {
            let line = try decoder.container(keyedBy: Key.self)
            switch try line.decode(String.self, forKey: .type) {
            case "step": self = .step(try Step(from: decoder))
            case "answer": self = .answer(try Answer(from: decoder))
            case "error": self = .error(try line.decode(String.self, forKey: .error))
            case let type: throw DecodingError.dataCorruptedError(forKey: .type, in: line, debugDescription: type)
            }
        }
    }

    private(set) var messages: [Message] = []
    /// What the model did for the last question so far.
    private(set) var steps: [Step] = []
    private(set) var failure: Failure?
    private(set) var isAsking = false
    var isOpen = false
    /// Beside the tabs instead of in front of them.
    var isPanel = false
    var coversTabs: Bool { isOpen && !isPanel }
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
        steps = []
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
                steps.removeAll { $0.state == "running" }
            }
            isAsking = false
        }
    }

    private func answer(to messages: [[String: Any]], in session: Session) async throws -> Message {
        for try await text in try await session.lines("chat", ["messages": messages]) where !text.isEmpty {
            switch try JSONDecoder().decode(Line.self, from: Data(text.utf8)) {
            case .step(let step):
                guard !Task.isCancelled else { break }
                if let i = steps.firstIndex(where: { $0.id == step.id }) { steps[i] = step } else { steps.append(step) }
            case .answer(let answer):
                return Message(
                    mine: false, text: answer.text, picks: answer.titles, steps: steps, model: answer.model, seconds: answer.seconds)
            case .error(let error): throw APIError(status: 502, message: error)
            }
        }
        // The connection ended before the answer.
        throw URLError(.networkConnectionLost)
    }

    func stop() {
        task?.cancel()
        isAsking = false
        steps.removeAll { $0.state == "running" }
    }

    func reset() {
        stop()
        messages = []
        steps = []
        failure = nil
    }

    /// Keeps the buttons of a title in step with what was just logged or saved.
    func replace(_ card: Card) {
        for m in messages.indices {
            for p in messages[m].picks.indices where messages[m].picks[p].id == card.id { messages[m].picks[p].title = card }
        }
    }
}
