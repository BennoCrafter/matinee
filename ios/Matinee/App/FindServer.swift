import SwiftUI

/// The first page anyone sees.
struct WelcomePage: View {
    @State private var searching = false

    var body: some View {
        NavigationStack {
            Form {
                Hero(title: Text(verbatim: "matinee"), text: Text("The films and shows of your household."))
                Section {
                    point("plus.circle", "Log with one tap", "What you watched, how it was and with whom.")
                    point("play.rectangle.on.rectangle", "Know what's next", "Your next episode, and where a film is running.")
                    point("house", "It stays at home", "Everything is on your own server.")
                }
                .listRowBackground(Color.clear).listRowSeparator(.hidden)
                BigButton(title: "Continue", busy: false) { searching = true }
            }
            .modifier(ThemedForm())
            .readable(560)
            .navigationDestination(isPresented: $searching) { FindServerPage() }
        }
    }

    private func point(_ symbol: String, _ title: LocalizedStringKey, _ text: LocalizedStringKey) -> some View {
        HStack(alignment: .top, spacing: 16) {
            Image(systemName: symbol).font(.title2).foregroundStyle(.tint).frame(width: 36).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.headline)
                Text(text).font(.subheadline).foregroundStyle(.muted)
            }
        }
        .padding(.vertical, 4)
        .accessibilityElement(children: .combine)
    }
}

struct FindServerPage: View {
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @Environment(\.openURL) private var openURL
    @Environment(\.scenePhase) private var scenePhase
    @State private var search = ServerSearch()
    @State private var byHand = false
    @State private var address = ""
    @State private var connecting: URL?
    @State private var trying = false
    @State private var failure: Failure?
    @FocusState private var typing: Bool

    var body: some View {
        Form {
            step
            results
            next
            manual
        }
        .animation(.default, value: search.state)
        .animation(.default, value: search.found.map(\.id))
        .sensoryFeedback(.success, trigger: search.found.count) { $1 > $0 }
        // Only the first time there is something to allow.
        .task { if search.state == .idle, search.wasAllowed { await search.run() } }
        // Back from Settings.
        .onChange(of: scenePhase) { if scenePhase == .active, search.state == .denied { look() } }
        .modifier(ThemedForm())
        .readable(560)
        .navigationBarTitleDisplayMode(.inline)
        .disabled(connecting != nil)
        .failureAlert(Binding { byHand ? nil : failure } set: { failure = $0 })
    }

    /// Where one is: the permission first, then the search, which starts by itself.
    @ViewBuilder private var step: some View {
        switch search.state {
        case .idle, .asking:
            Hero(
                symbol: "network", title: Text("Allow local network"),
                text: Text("Your server runs on a computer in your home. iOS asks you next: tap Allow, so that matinee can find it."))
        case .denied:
            Hero(
                symbol: "lock", title: Text("Local network is off"),
                text: Text("Allow Local Network for matinee in Settings. An address on the internet works without it."))
        case .noNetwork:
            Hero(symbol: "wifi.slash", title: Text("No Wi-Fi"), text: Text("Connect to the Wi-Fi of your server and search again."))
        case .searching:
            Hero(symbol: "wifi", busy: true, title: Text("Looking for your server"), text: Text("This takes a few seconds."))
        case .done where search.found.isEmpty:
            Hero(
                symbol: "magnifyingglass", title: Text("No matinee found"),
                text: Text("Is the server running, and is this device in the same Wi-Fi?"))
        case .done:
            Hero(symbol: "checkmark", title: Text("Server found"), text: Text("Choose yours to sign in."))
        }
    }

    @ViewBuilder private var results: some View {
        if !search.found.isEmpty {
            Section {
                ForEach(search.found) { server in
                    Button { connect(server.url) } label: { row(server) }.buttonStyle(.plain)
                }
            }
            .listRowBackground(palette.card.color)
        }
    }

    @ViewBuilder private var next: some View {
        switch search.state {
        case .idle, .asking:
            BigButton(title: "Continue", busy: search.state == .asking, action: look).disabled(search.state == .asking)
        case .denied:
            BigButton(title: "Open Settings", busy: false) {
                if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) }
            }
        case .searching:
            ProgressView(value: search.progress).accessibilityLabel("Looking for your server")
                .listRowBackground(Color.clear).listRowSeparator(.hidden)
        case .noNetwork, .done:
            if search.found.isEmpty { BigButton(title: "Search again", busy: false, action: look) } else {
                Button("Search again", systemImage: "arrow.clockwise", action: look)
                    .buttonStyle(.glass).frame(maxWidth: .infinity)
                    .listRowBackground(Color.clear).listRowSeparator(.hidden)
            }
        }
    }

    private func look() {
        Task { await search.run() }
    }

    private func row(_ server: FoundServer) -> some View {
        HStack(spacing: 14) {
            Image(systemName: "server.rack").font(.title3).foregroundStyle(.tint).frame(width: 32).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text(verbatim: server.name ?? server.url.shortAddress).font(.headline)
                Group {
                    if server.name != nil { Text(verbatim: server.url.shortAddress) }
                    if server.setup { Text("New, without accounts") } else { Text("Version \(server.version)") }
                }
                .font(.footnote).foregroundStyle(.muted)
            }
            Spacer(minLength: 0)
            if connecting == server.url { ProgressView() } else {
                Image(systemName: "chevron.forward").font(.footnote.bold()).foregroundStyle(.muted)
            }
        }
        .padding(.vertical, 4).contentShape(.rect)
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder private var manual: some View {
        if byHand {
            Section {
                HStack {
                    TextField("Server address", text: $address, prompt: Text(verbatim: "minibob:8017"))
                        .keyboardType(.URL).textContentType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                        .submitLabel(.go).focused($typing).onSubmit(tryAddress)
                    if trying { ProgressView() } else {
                        Button("Connect", systemImage: "arrow.forward.circle.fill", action: tryAddress)
                            .labelStyle(.iconOnly).font(.title2).buttonStyle(.plain).foregroundStyle(.tint)
                            .disabled(address.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                }
            } header: {
                Text("Address")
            } footer: {
                if let failure { failure.text.foregroundStyle(.red) } else {
                    Text("A name or number like minibob or 192.168.1.20, or a whole address with https.").foregroundStyle(.muted)
                }
            }
            .listRowBackground(palette.card.color)
        } else {
            Button("Enter address by hand") {
                if address.isEmpty { address = session.server?.absoluteString ?? "" }
                failure = nil
                withAnimation { byHand = true }
                typing = true
            }
            .frame(maxWidth: .infinity).listRowBackground(Color.clear).listRowSeparator(.hidden)
        }
    }

    private func connect(_ url: URL) {
        connecting = url
        Task {
            do { try await session.connect(to: url) } catch { failure = Failure(error) }
            connecting = nil
        }
    }

    private func tryAddress() {
        guard !trying, !address.isEmpty else { return }
        trying = true
        failure = nil
        Task {
            do { try await session.connect(to: firstAnswering(serverURLs(from: address))) } catch { failure = Failure(error) }
            trying = false
        }
    }

    private func firstAnswering(_ urls: [URL], mayAsk: Bool = true) async throws -> URL {
        guard let first = urls.first else { throw APIError(status: 400, message: "That is not a server address") }
        var problem: any Error = URLError(.cannotConnectToHost)
        for url in urls {
            do { return try await FoundServer.ask(url, timeout: 5).url } catch {
                if error is FoundServer.NotMatinee { problem = APIError(status: 404, message: "There is no matinee at this address") }
                // The very first request only makes iOS ask for the permission and fails right away.
                if mayAsk, (error as? URLError)?.code == .notConnectedToInternet {
                    guard await localNetworkAllowed(asking: first.host()) else {
                        throw APIError(status: 0, message: "matinee may not use your local network. You can allow it in Settings.")
                    }
                    return try await firstAnswering(urls, mayAsk: false)
                }
            }
        }
        throw problem
    }
}

struct Hero: View {
    /// Instead of the app's icon.
    var symbol: String?
    var busy = false
    var title: Text
    var text: Text
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        VStack(spacing: 10) {
            if let symbol {
                Image(systemName: symbol).font(.system(size: 38, weight: .semibold)).foregroundStyle(.tint)
                    .contentTransition(.symbolEffect(.replace))
                    .symbolEffect(.variableColor.iterative, isActive: busy && !reduceMotion)
                    .frame(width: 84, height: 84).background(.tint.opacity(0.12), in: .circle).padding(.bottom, 6)
                    .accessibilityHidden(true)
            // The app's own icon, in the size the home screen gets.
            } else if let icon = UIImage(named: "AppIcon60x60") {
                Image(uiImage: icon).resizable().frame(width: 84, height: 84).clipShape(.rect(cornerRadius: 20))
                    .shadow(color: .black.opacity(0.15), radius: 12, y: 6).padding(.bottom, 6)
                    .accessibilityHidden(true)
            }
            title.font(.largeTitle.weight(.heavy)).accessibilityAddTraits(.isHeader)
            text.foregroundStyle(.muted)
        }
        .fixedSize(horizontal: false, vertical: true)
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity).padding(.top, 24)
        .listRowBackground(Color.clear).listRowSeparator(.hidden)
    }
}

struct BigButton: View {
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
