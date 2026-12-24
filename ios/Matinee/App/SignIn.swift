import SwiftUI

struct SignInPage: View {
    var creating: Bool
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @State private var name = ""
    @State private var password = ""
    @State private var failure: Failure?
    @State private var busy = false
    @FocusState private var field: Field?

    private enum Field { case name, password }

    var body: some View {
        NavigationStack {
            Form {
                Hero(
                    title: creating ? Text("Create the first account") : Text("Good to see you"),
                    text: creating ? Text("It can add the others later.") : Text("Sign in with your matinee account."))
                Section {
                    TextField("Name", text: $name)
                        .textContentType(.username).textInputAutocapitalization(.words).autocorrectionDisabled()
                        .focused($field, equals: .name).submitLabel(.next).onSubmit { field = .password }
                    SecureField("Password", text: $password)
                        .textContentType(creating ? .newPassword : .password)
                        .focused($field, equals: .password).submitLabel(.go).onSubmit(signIn)
                } footer: {
                    if let failure {
                        Label { failure.text } icon: { Image(systemName: "exclamationmark.circle") }.foregroundStyle(.red)
                    } else if creating {
                        Text("At least 8 characters.").foregroundStyle(.muted)
                    }
                }
                .listRowBackground(palette.card.color)
                BigButton(title: creating ? "Create account" : "Sign in", busy: busy, action: signIn)
                    .disabled(name.isEmpty || password.count < (creating ? 8 : 1))
                Section("Server") {
                    Label { Text(verbatim: session.server?.shortAddress ?? "") } icon: { Image(systemName: "server.rack") }
                    NavigationLink("Other server") { FindServerPage() }
                }
                .listRowBackground(palette.card.color)
            }
            .modifier(ThemedForm())
            .readable(560)
        }
    }

    private func signIn() {
        guard !busy, !name.isEmpty, !password.isEmpty else { return }
        busy = true
        failure = nil
        Task {
            do { try await session.signIn(name: name, password: password, creating: creating) } catch {
                failure = Failure(error)
                AccessibilityNotification.Announcement(localized(error.explanation, session.locale)).post()
                // Ready to type it again.
                if !creating { password = ""; field = .password }
            }
            busy = false
        }
    }
}

struct UnreachablePage: View {
    var error: any Error
    @Environment(Session.self) private var session

    var body: some View {
        NavigationStack {
            ContentUnavailableView {
                Label("matinee is not reachable", systemImage: "wifi.exclamationmark")
            } description: {
                Failure(error).text
            } actions: {
                Button("Try again") { Task { await session.start() } }.buttonStyle(.glass)
                NavigationLink("Other server") { FindServerPage() }
            }
        }
    }
}
