import SwiftUI

struct Failure: Identifiable {
    let id = UUID()
    let message: String
    var retry: (() -> Void)?

    init(_ error: any Error, retry: (() -> Void)? = nil) {
        message = error.explanation
        self.retry = retry
    }

    var text: Text { serverText(message) }
}

/// Known sentences of the server are in the string catalog, others are shown as they came.
func serverText(_ sentence: String) -> Text {
    if let m = sentence.wholeMatch(of: /(\S+) can't be reached/) { return Text("\(String(m.1)) can't be reached") }
    if let m = sentence.wholeMatch(of: /(\S+) refused the key or login/) { return Text("\(String(m.1)) refused the key or login") }
    if let m = sentence.wholeMatch(of: /(\S+) answered with error (\d+)/) { return Text("\(String(m.1)) answered with error \(String(m.2))") }
    if let m = sentence.wholeMatch(of: /JustWatch answered with (\d+) offers/) { return Text("JustWatch answered with \(String(m.1)) offers") }
    if let m = sentence.wholeMatch(of: /Jellyfin answered: (\d+) films and shows/) { return Text("Jellyfin answered: \(String(m.1)) films and shows") }
    if let m = sentence.wholeMatch(of: /magpie (\S+) answered/) { return Text("magpie \(String(m.1)) answered") }
    if let m = sentence.wholeMatch(of: /(\S+) and (\S+) answered/) { return Text("\(String(m.1)) and \(String(m.2)) answered") }
    if let m = sentence.wholeMatch(of: /(\S+) answered/) { return Text("\(String(m.1)) answered") }
    return Text(LocalizedStringKey(sentence))
}

extension Error {
    var explanation: String {
        switch self {
        case let error as APIError: error.message
        case is URLError: "matinee can't reach your server. Are you in your home network?"
        case is DecodingError: "The server sent something this app doesn't understand. Is one of them outdated?"
        default: localizedDescription
        }
    }
}

extension View {
    func failureAlert(_ failure: Binding<Failure?>) -> some View {
        alert("That didn't work", item: failure) { failure in
            if let retry = failure.retry {
                Button("Try again", action: retry)
                Button("Cancel", role: .cancel) {}
            }
        } message: { $0.text }
    }
}

/// Fills a page that has nothing to show yet.
struct LoadingOrFailed: View {
    var failure: Failure?

    var body: some View {
        if let failure {
            ContentUnavailableView {
                Label("That didn't work", systemImage: "wifi.exclamationmark")
            } description: {
                failure.text
            } actions: {
                if let retry = failure.retry { Button("Try again", action: retry).buttonStyle(.glass) }
            }
        } else {
            ProgressView().frame(maxWidth: .infinity, minHeight: 240)
        }
    }
}

/// A quiet line above pages that show an older state.
struct StaleNote: View {
    var failure: Failure?
    @Environment(Session.self) private var session

    var body: some View {
        if session.offline {
            Label("Offline. This is how it looked last time.", systemImage: "wifi.slash")
                .font(.footnote).foregroundStyle(.muted)
        } else if let failure {
            Label { failure.text } icon: { Image(systemName: "exclamationmark.triangle") }
                .font(.footnote).foregroundStyle(.muted)
        }
    }
}
