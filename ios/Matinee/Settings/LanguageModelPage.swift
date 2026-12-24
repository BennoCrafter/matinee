import SwiftUI

/// For admins: which language model answers the household.
struct LanguageModelPage: View {
    @Environment(Session.self) private var session
    @State private var ai: AISetup?
    @State private var editing: AIPart?
    @State private var testing = false
    @State private var answer: String?
    @State private var problem: Failure?
    @State private var failure: Failure?
    @State private var unreachable: Failure?

    var body: some View {
        SettingsForm("Language model") {
            if let ai { sections(ai) } else { LoadingOrFailed(failure: unreachable).listRowBackground(Color.clear) }
        }
        .navigationDestination(item: $editing) { part in
            if let ai {
                AIServerPage(part: part, ai: ai) { new in
                    self.ai = new
                    (editing, answer, problem) = (nil, nil, nil)
                    Task { await session.loadMeta() }
                }
            }
        }
        // The search index grows in the background.
        .task(id: ai?.search.building) {
            repeat {
                await load()
                try? await Task.sleep(for: .seconds(4))
            } while !Task.isCancelled && ai?.search.building == true
        }
        .failureAlert($failure)
    }

    @ViewBuilder private func sections(_ ai: AISetup) -> some View {
        let ready = !ai.chat.model.isEmpty
        Section {
            if ready { Toggle("Switched on", isOn: Binding { ai.enabled } set: { turn($0) }) }
            row(ai, .chat, ready ? "Model" : "Choose a model", ai.chat.model)
        } footer: {
            Text("Powers the chat and picks better suggestions for tonight, for everyone in your household.").foregroundStyle(.muted)
        }
        if ready {
            Section {
                row(ai, .embed, "Model", ai.embed.model)
                if !ai.embed.model.isEmpty, ai.search.total > 0 {
                    let known = min(ai.search.known, ai.search.total)
                    VStack(alignment: .leading, spacing: 8) {
                        LabeledContent("Ready to search") { Text("\(known) of \(ai.search.total) titles") }
                        if ai.search.building { ProgressView(value: Double(known), total: Double(ai.search.total)).accessibilityHidden(true) }
                    }
                }
            } header: {
                Text("Search by meaning")
            } footer: {
                Text("Lets the chat find titles by what they are about, not only by name and genre.").foregroundStyle(.muted)
            }
            Section {
                Button(action: test) {
                    HStack {
                        Label("Test it", systemImage: "bolt")
                        Spacer()
                        if testing { ProgressView() }
                    }
                }
                .disabled(testing || !ai.enabled)
            } footer: {
                if let problem { problem.text.foregroundStyle(.red) }
                else if let answer { Label { serverText(answer) } icon: { Image(systemName: "checkmark.circle") }.foregroundStyle(.muted) }
                else if testing { Text("This can take a minute.").foregroundStyle(.muted) }
            }
        }
    }

    private func row(_ ai: AISetup, _ part: AIPart, _ title: LocalizedStringKey, _ model: String) -> some View {
        Button { editing = part } label: {
            HStack(spacing: 10) {
                LabeledContent {
                    if !model.isEmpty { Text(verbatim: model) } else if part == .embed { Text("Off") }
                } label: {
                    Text(title)
                    if !model.isEmpty { Text(verbatim: ai.label(part == .embed && ai.embed.url.isEmpty ? ai.chat.url : part == .embed ? ai.embed.url : ai.chat.url)).font(.footnote).foregroundStyle(.muted) }
                }
                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(.tertiary).accessibilityHidden(true)
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
    }

    private func load() async {
        do {
            ai = try await session.get("ai")
            unreachable = nil
        } catch {
            if !error.isCancellation, ai == nil { unreachable = Failure(error) { Task { await load() } } }
        }
    }

    private func turn(_ on: Bool) {
        ai?.enabled = on
        Task {
            do {
                ai = try await session.post("ai", ["enabled": on])
                await session.loadMeta()
            } catch {
                ai?.enabled = !on
                failure = Failure(error)
            }
        }
    }

    private func test() {
        (testing, answer, problem) = (true, nil, nil)
        Task {
            do {
                let result: [String: String] = try await session.post("ai/test")
                answer = result["text"]
            } catch { problem = Failure(error) }
            testing = false
        }
    }
}

enum AIPart: String { case chat, embed }

/// Provider, address and key. Connecting lists the models, and only choosing one saves anything.
private struct AIServerPage: View {
    enum Provider: Hashable { case off, sameServer, preset(String), other }

    var part: AIPart
    var ai: AISetup
    var saved: (AISetup) -> Void
    @Environment(Session.self) private var session
    @State private var provider: Provider
    @State private var url: String
    @State private var key = ""
    @State private var models: [AISetup.Model] = []
    @State private var choosing = false
    @State private var busy = false
    @State private var failure: Failure?

    init(part: AIPart, ai: AISetup, saved: @escaping (AISetup) -> Void) {
        (self.part, self.ai, self.saved) = (part, ai, saved)
        let old = part == .chat ? ai.chat : ai.embed
        let preset = ai.presets.first { $0.url == old.url }
        let first: Provider = if part == .embed, old.url.isEmpty { .sameServer }
            else if let preset { .preset(preset.name) }
            else if old.url.isEmpty, let suggestion = ai.presets.first { .preset(suggestion.name) }
            else { .other }
        _provider = State(initialValue: first)
        _url = State(initialValue: old.url.isEmpty && part == .chat ? ai.presets.first?.url ?? "" : old.url)
    }

    private var old: AISetup.Part { part == .chat ? ai.chat : ai.embed }
    private var ownServer: Bool { provider != .off && provider != .sameServer }
    private var preset: AISetup.Preset? {
        if case .preset(let name) = provider { ai.presets.first { $0.name == name } } else { nil }
    }
    private var address: String { url.trimmingCharacters(in: .whitespaces) }
    /// The server only uses a stored key for the address it belongs to.
    private var keyStored: Bool { old.has_key && address == old.url }

    var body: some View {
        SettingsForm(part == .chat ? "Language model" : "Search by meaning") {
            Section("Provider") {
                Picker("Provider", selection: $provider) {
                    if part == .embed {
                        Label("Off", systemImage: "circle.slash").tag(Provider.off)
                        Label("Same server as the chat", systemImage: "bubble.left.and.text.bubble.right").tag(Provider.sameServer)
                    }
                    ForEach(ai.presets) { preset in
                        Label {
                            Text(verbatim: preset.label)
                            Text(preset.local ? "Runs on your own computer" : "Online service, needs a key").font(.footnote).foregroundStyle(.muted)
                        } icon: { Image(systemName: preset.local ? "house" : "cloud") }
                        .tag(Provider.preset(preset.name))
                    }
                    Label {
                        Text("Other")
                        Text("Anything OpenAI-compatible").font(.footnote).foregroundStyle(.muted)
                    } icon: { Image(systemName: "server.rack") }
                    .tag(Provider.other)
                }
                .pickerStyle(.inline).labelsHidden()
            }
            if ownServer { connection }
            Section {
                Button(action: go) {
                    HStack {
                        if provider == .off { Text("Save") } else { Text("Connect and show models") }
                        Spacer()
                        if busy { ProgressView() }
                    }
                }
                .disabled(busy || (ownServer && address.isEmpty) || (preset?.needs_key == true && key.isEmpty && !keyStored))
            } footer: {
                if let failure { failure.text.foregroundStyle(.red) }
            }
        }
        .onChange(of: provider) {
            (key, failure) = ("", nil)
            url = if let preset { preset.url } else if provider == .other, !ai.presets.contains(where: { $0.url == old.url }) { old.url } else { "" }
        }
        .navigationDestination(isPresented: $choosing) {
            AIModelList(part: part, models: models, current: old.model, recipient: recipient, save: save)
        }
    }

    @ViewBuilder private var connection: some View {
        Section {
            TextField("Address", text: $url, prompt: Text(verbatim: "http://…/v1"))
                .keyboardType(.URL).textContentType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
        } header: {
            Text("Address")
        } footer: {
            Text("As your matinee server reaches it, not this device.").foregroundStyle(.muted)
        }
        if preset?.needs_key != false {
            Section {
                SecureField("API key", text: $key, prompt: keyStored ? Text("Stored") : Text("Not set"))
                    // Any other type makes iOS offer to save the key as a password.
                    .textContentType(.oneTimeCode)
                if let page = preset?.key_url.flatMap(URL.init) {
                    Link(destination: page) { Label("Get a key", systemImage: "arrow.up.right") }
                }
            } header: {
                Text("API key")
            } footer: {
                if preset == nil { Text("Only if this server asks for one.").foregroundStyle(.muted) }
            }
        }
        if let recipient { Section { AIWarning(recipient: recipient, part: part) } }
    }

    /// Who gets to read along, unless it runs at home.
    private var recipient: String? {
        switch provider {
        case .off, .sameServer: nil
        case .preset: preset?.local == true ? nil : preset?.label
        case .other: address.isEmpty ? nil : ai.label(address)
        }
    }

    private func go() {
        if provider == .off { Task { try? await save("") } } else { connect() }
    }

    private func connect() {
        (busy, failure) = (true, nil)
        Task {
            do {
                // The chat's key belongs to the chat's address, so its server is asked as the chat.
                var body = provider == .sameServer ? ["part": "chat", "url": ai.chat.url] : ["part": part.rawValue, "url": address]
                if !key.isEmpty { body["key"] = key }
                models = try await session.post("ai/models", body)
                choosing = true
            } catch { failure = Failure(error) }
            busy = false
        }
    }

    private func save(_ model: String) async throws {
        var new = ["url": ownServer ? address : "", "model": model]
        if !key.isEmpty { new["key"] = key }
        do { saved(try await session.post("ai", [part.rawValue: new])) } catch {
            failure = Failure(error)
            throw error
        }
    }
}

private struct AIWarning: View {
    var recipient: String
    var part: AIPart

    var body: some View {
        Label {
            if part == .chat { Text("Questions, ratings and moods go to \(recipient), and the diary with its notes from everyone who lets the chat read it.") }
            else { Text("Questions and the descriptions of titles go to \(recipient).") }
        } icon: { Image(systemName: "exclamationmark.triangle").foregroundStyle(.orange) }
        .font(.subheadline)
    }
}

private struct AIModelList: View {
    var part: AIPart
    var models: [AISetup.Model]
    var recipient: String?
    var save: (String) async throws -> Void
    @State private var chosen: String
    @State private var search = ""
    @State private var busy = false
    @State private var failure: Failure?

    init(part: AIPart, models: [AISetup.Model], current: String, recipient: String?, save: @escaping (String) async throws -> Void) {
        (self.part, self.models, self.recipient, self.save) = (part, models, recipient, save)
        _chosen = State(initialValue: models.contains { $0.name == current } ? current : "")
    }

    var body: some View {
        let found = search.isEmpty ? models : models.filter { $0.name.localizedStandardContains(search) }
        let fits = found.filter(suits)
        SettingsForm("Choose a model") {
            if let recipient { Section { AIWarning(recipient: recipient, part: part) } }
            if !fits.isEmpty { Section("Suitable") { ForEach(fits, content: row) } }
            if fits.count < found.count {
                Section {
                    ForEach(found.filter { !suits($0) }, content: row)
                } header: { Text("Made for something else") }
            }
        }
        .overlay {
            if models.isEmpty { ContentUnavailableView("This server has no models yet", systemImage: "tray") }
            else if found.isEmpty { ContentUnavailableView("No model has this name", systemImage: "magnifyingglass") }
        }
        .searchable(text: $search, prompt: "Model")
        .autocorrectionDisabled()
        .toolbar {
            ToolbarItem(placement: .confirmationAction) { ConfirmButton("Save", action: store).disabled(busy || chosen.isEmpty) }
        }
        .failureAlert($failure)
    }

    private func suits(_ model: AISetup.Model) -> Bool { part == .chat ? model.chat : model.embed }

    private func row(_ model: AISetup.Model) -> some View {
        Button { chosen = model.name } label: {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(verbatim: model.name)
                    HStack(spacing: 6) {
                        if let size = model.size { Text(verbatim: size) }
                        if model.chat { Text("Chat") }
                        if model.embed { Text("Search by meaning") }
                    }
                    .font(.footnote).foregroundStyle(.muted)
                }
                Spacer()
                if chosen == model.name { Image(systemName: "checkmark").fontWeight(.semibold).foregroundStyle(.tint) }
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(chosen == model.name ? .isSelected : [])
    }

    private func store() {
        busy = true
        Task {
            do { try await save(chosen) } catch { failure = Failure(error) }
            busy = false
        }
    }
}
