import SwiftUI

struct ServerPage: View {
    var address = ""
    @Environment(Session.self) private var session
    @State private var text = ""
    @State private var failure: Failure?
    @State private var busy = false

    var body: some View {
        Welcome(text: "Films and shows, at home.") {
            Section {
                TextField("Server address", text: $text, prompt: Text(verbatim: "http://minibob:8017"))
                    .keyboardType(.URL).textContentType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                    .submitLabel(.continue).onSubmit(connect)
            } footer: {
                if let failure { failure.text.foregroundStyle(.red) } else { Text("The address matinee has in your home network.").foregroundStyle(.muted) }
            }
            BigButton(title: "Continue", busy: busy, action: connect).disabled(text.isEmpty)
        }
        .onAppear { if text.isEmpty { text = address } }
    }

    private func connect() {
        guard !busy else { return }
        busy = true
        Task {
            do { try await session.connect(to: text) } catch { failure = Failure(error) }
            busy = false
        }
    }
}

struct SignInPage: View {
    var creating: Bool
    @Environment(Session.self) private var session
    @State private var name = ""
    @State private var password = ""
    @State private var failure: Failure?
    @State private var busy = false
    @State private var otherServer = false
    @FocusState private var inPassword: Bool

    var body: some View {
        if otherServer {
            ServerPage(address: session.server?.absoluteString ?? "")
        } else {
            Welcome(text: creating ? "Create the first account. It can add the others later." : "Good to see you.") {
                Section {
                    TextField("Name", text: $name)
                        .textContentType(.username).textInputAutocapitalization(.words).autocorrectionDisabled()
                        .submitLabel(.next).onSubmit { inPassword = true }
                    SecureField("Password", text: $password)
                        .textContentType(creating ? .newPassword : .password)
                        .focused($inPassword).submitLabel(.go).onSubmit(signIn)
                } footer: {
                    if let failure { failure.text.foregroundStyle(.red) } else if creating { Text("At least 8 characters.").foregroundStyle(.muted) }
                }
                BigButton(title: creating ? "Create account" : "Sign in", busy: busy, action: signIn)
                    .disabled(name.isEmpty || password.count < (creating ? 8 : 1))
                Section {
                    Button("Use another server") { otherServer = true }.frame(maxWidth: .infinity)
                } footer: {
                    Text(verbatim: session.server?.absoluteString ?? "").frame(maxWidth: .infinity)
                }
                .listRowBackground(Color.clear)
            }
        }
    }

    private func signIn() {
        guard !busy, !name.isEmpty, !password.isEmpty else { return }
        busy = true
        Task {
            do { try await session.signIn(name: name, password: password, creating: creating) } catch { failure = Failure(error) }
            busy = false
        }
    }
}

struct UnreachablePage: View {
    var error: any Error
    @Environment(Session.self) private var session
    @State private var otherServer = false

    var body: some View {
        if otherServer {
            ServerPage(address: session.server?.absoluteString ?? "")
        } else {
            ContentUnavailableView {
                Label("matinee is not reachable", systemImage: "wifi.exclamationmark")
            } description: {
                Failure(error).text
            } actions: {
                Button("Try again") { Task { await session.start() } }.buttonStyle(.glass)
                Button("Use another server") { otherServer = true }
            }
        }
    }
}

private struct Welcome<Content: View>: View {
    var text: LocalizedStringKey
    @ViewBuilder var content: Content

    var body: some View {
        Form {
            VStack(spacing: 6) {
                Text(verbatim: "matinee").font(.largeTitle.weight(.heavy))
                Text(text).foregroundStyle(.muted).multilineTextAlignment(.center)
            }
            .frame(maxWidth: .infinity).padding(.top, 48)
            .listRowBackground(Color.clear)
            .accessibilityElement(children: .combine)
            content
        }
        .modifier(ThemedForm())
    }
}

private struct BigButton: View {
    var title: LocalizedStringKey
    var busy: Bool
    var action: () -> Void
    @Environment(\.palette) private var palette

    var body: some View {
        Button(action: action) {
            ZStack {
                Text(title).font(.headline).opacity(busy ? 0 : 1)
                if busy { ProgressView().tint(palette.onAccent.color) }
            }
            .foregroundStyle(palette.onAccent.color).frame(maxWidth: .infinity)
        }
        .buttonStyle(.glassProminent).controlSize(.large)
        .listRowBackground(Color.clear).listRowInsets(.init())
    }
}
