import SwiftUI

/// Everything about AI: what each person wants from it, and for admins which providers and models the household uses.
struct AIPage: View {
    @Environment(Session.self) private var session
    @State private var ai: AISetup?
    @State private var testing = false
    @State private var answer: String?
    @State private var problem: Failure?
    @State private var failure: Failure?
    @State private var unreachable: Failure?

    var body: some View {
        SettingsForm("AI") {
            Section {
                NavigationLink { ChatSettingsPage() } label: { Label("Chat and suggestions", systemImage: "bubble.left.and.text.bubble.right") }
                NavigationLink { TokensPage() } label: { Label("Access for Claude", systemImage: "key") }
            }
            if session.me?.admin == true {
                if let ai { household(ai) } else { LoadingOrFailed(failure: unreachable).listRowBackground(Color.clear) }
            }
        }
        // The search index grows in the background.
        .task(id: ai?.search.building) {
            guard session.me?.admin == true else { return }
            repeat {
                await load()
                try? await Task.sleep(for: .seconds(4))
            } while !Task.isCancelled && ai?.search.building == true
        }
        .failureAlert($failure)
    }

    @ViewBuilder private func household(_ ai: AISetup) -> some View {
        Section {
            ForEach(ai.providers) { provider in
                NavigationLink { ProviderPage(ai: ai, provider: provider, changed: changed) } label: {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(verbatim: ai.label(provider.url))
                        Text(verbatim: ai.host(provider.url)).font(.footnote).foregroundStyle(.muted)
                    }
                }
            }
            NavigationLink { ProviderPage(ai: ai, provider: nil, changed: changed) } label: { Label("Add a provider", systemImage: "plus") }
        } header: {
            Text("Providers")
        } footer: {
            Text("Where your models run, at home or online. Connect one here once, then choose below what it does. This is for the whole household.").foregroundStyle(.muted)
        }
        if !ai.providers.isEmpty {
            Section {
                job(ai, .chat, "Chat", none: "Choose a model")
                if !ai.jobs.chat.model.isEmpty {
                    job(ai, .picks, "Suggestions", none: "Same as the chat")
                    job(ai, .embed, "Search by meaning", none: "Off")
                    if !ai.jobs.embed.model.isEmpty, ai.search.total > 0 { progress(ai.search) }
                }
            } header: {
                Text("Models")
            } footer: {
                Text("Search by meaning lets the chat find titles by what they are about, not only by name and genre.").foregroundStyle(.muted)
            }
        }
        if !ai.jobs.chat.model.isEmpty { more(ai) }
    }

    private func job(_ ai: AISetup, _ job: AIJob, _ title: LocalizedStringKey, none: LocalizedStringKey) -> some View {
        let now = ai.jobs[job]
        return NavigationLink { JobPage(job: job, title: title, ai: ai, changed: changed) } label: {
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                Group {
                    if now.model.isEmpty { Text(none) } else { Text(verbatim: "\(now.model) · \(ai.name(of: now.provider))") }
                }
                .font(.footnote).foregroundStyle(.muted)
            }
        }
    }

    private func progress(_ search: AISetup.Search) -> some View {
        let known = min(search.known, search.total)
        return VStack(alignment: .leading, spacing: 8) {
            LabeledContent("Ready to search") { Text("\(known) of \(search.total) titles") }
            if search.building { ProgressView(value: Double(known), total: Double(search.total)).accessibilityHidden(true) }
        }
    }

    @ViewBuilder private func more(_ ai: AISetup) -> some View {
        Section {
            Toggle("Use AI in matinee", isOn: Binding { ai.enabled } set: { on in save(["enabled": on]) { $0.enabled = on } })
            Picker("How long an answer may take", selection: Binding { ai.timeout } set: { seconds in save(["timeout": seconds]) { $0.timeout = seconds } }) {
                ForEach(Array(Set([60, 120, 300, 600, ai.timeout])).sorted(), id: \.self) {
                    Text(Duration.seconds($0), format: .units(allowed: [.minutes, .seconds], width: .wide)).tag($0)
                }
            }
        } footer: {
            Text("Without it there's no chat, and suggestions only go by your lists and ratings.").foregroundStyle(.muted)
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

    private func changed(_ new: AISetup) {
        (ai, answer, problem) = (new, nil, nil)
        Task { await session.loadMeta() }
    }

    private func load() async {
        do {
            ai = try await session.get("ai")
            unreachable = nil
        } catch {
            if !error.isCancellation, ai == nil { unreachable = Failure(error) { Task { await load() } } }
        }
    }

    private func save(_ body: [String: Any], now change: (inout AISetup) -> Void) {
        let before = ai
        if var new = ai { change(&new); ai = new }
        Task {
            do { changed(try await session.post("ai", body)) } catch {
                ai = before
                failure = Failure(error)
            }
        }
    }

    private func test() {
        (testing, answer, problem) = (true, nil, nil)
        Task {
            do {
                // Up to three models, one after the other.
                let result: [String: String] = try await session.post("ai/test", timeout: TimeInterval(3 * (ai?.timeout ?? 120)))
                answer = result["text"]
            } catch { problem = Failure(error) }
            testing = false
        }
    }
}

/// Address and key. The server only saves a provider that answers.
private struct ProviderPage: View {
    private static let other = "other"

    var ai: AISetup
    /// None to add one.
    var provider: AISetup.Provider?
    var changed: (AISetup) -> Void
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    @State private var kind: String
    @State private var url: String
    @State private var key = ""
    @State private var busy = false
    @State private var removing = false
    @State private var failure: Failure?

    init(ai: AISetup, provider: AISetup.Provider?, changed: @escaping (AISetup) -> Void) {
        (self.ai, self.provider, self.changed) = (ai, provider, changed)
        let preset = provider == nil ? ai.presets.first : ai.preset(for: provider?.url ?? "")
        _kind = State(initialValue: preset?.name ?? Self.other)
        _url = State(initialValue: provider?.url ?? preset?.url ?? "")
    }

    private var preset: AISetup.Preset? { ai.presets.first { $0.name == kind } }
    private var address: String { url.trimmingCharacters(in: .whitespaces) }
    /// The server only uses a stored key for the address it belongs to.
    private var keyStored: Bool { provider.map { $0.has_key && $0.url == address } ?? false }

    var body: some View {
        SettingsForm(provider == nil ? "Add a provider" : "Provider") {
            if provider == nil { kinds }
            Section {
                TextField("Address", text: $url, prompt: Text(verbatim: "http://…/v1"))
                    .keyboardType(.URL).textContentType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
            } header: {
                Text("Address")
            } footer: {
                Text("As your matinee server reaches it, not this device.").foregroundStyle(.muted)
            }
            if preset?.needs_key != false || provider?.has_key == true { keyField }
            Section {
                Button(action: connect) {
                    HStack {
                        Text("Connect")
                        Spacer()
                        if busy { ProgressView() }
                    }
                }
                .disabled(busy || address.isEmpty || (preset?.needs_key == true && key.isEmpty && !keyStored))
            } footer: {
                if let failure { failure.text.foregroundStyle(.red) }
                else if provider?.removable == false { Text("This one comes from your server's environment.").foregroundStyle(.muted) }
            }
            if provider?.removable == true {
                Button("Remove this provider", role: .destructive) { removing = true }
                    .foregroundStyle(.red)
                    .confirmationDialog("Remove this provider?", isPresented: $removing, titleVisibility: .visible) {
                        Button("Remove", role: .destructive, action: remove)
                    } message: { Text("What its models did, others have to do. If you come back, you'll have to enter the key again.") }
            }
        }
        .onChange(of: kind) { (url, key, failure) = (preset?.url ?? "", "", nil) }
    }

    private var kinds: some View {
        Section("Provider") {
            Picker("Provider", selection: $kind) {
                ForEach(ai.presets) { preset in
                    Label {
                        Text(verbatim: preset.label)
                        Text(preset.local ? "Runs on your own computer" : "Online service, needs a key").font(.footnote).foregroundStyle(.muted)
                    } icon: { Image(systemName: preset.local ? "house" : "cloud") }
                    .tag(preset.name)
                }
                Label {
                    Text("Other")
                    Text("Anything OpenAI-compatible").font(.footnote).foregroundStyle(.muted)
                } icon: { Image(systemName: "server.rack") }
                .tag(Self.other)
            }
            .pickerStyle(.inline).labelsHidden()
        }
    }

    private var keyField: some View {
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

    private func connect() {
        (busy, failure) = (true, nil)
        Task {
            do {
                var body = ["url": address]
                if let provider { body["id"] = provider.id }
                if !key.isEmpty { body["key"] = key }
                changed(try await session.post("ai/providers", body, timeout: 60))
                dismiss()
            } catch { failure = Failure(error) }
            busy = false
        }
    }

    private func remove() {
        guard let provider else { return }
        Task {
            do {
                try await session.delete("ai/providers/\(provider.id)")
                changed(try await session.get("ai"))
                dismiss()
            } catch { failure = Failure(error) }
        }
    }
}

/// Picks the provider and model for one job.
private struct JobPage: View {
    var job: AIJob
    var title: LocalizedStringKey
    var ai: AISetup
    var changed: (AISetup) -> Void
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    @State private var provider: String
    @State private var models: [AISetup.Model]?
    @State private var chosen: String
    @State private var search = ""
    @State private var busy = false
    @State private var unreachable: Failure?
    @State private var failure: Failure?

    init(job: AIJob, title: LocalizedStringKey, ai: AISetup, changed: @escaping (AISetup) -> Void) {
        (self.job, self.title, self.ai, self.changed) = (job, title, ai, changed)
        let first = [ai.jobs[job].provider, ai.jobs.chat.provider, ai.providers.first?.id ?? ""].first { !$0.isEmpty }
        _provider = State(initialValue: first ?? "")
        _chosen = State(initialValue: ai.jobs[job].model)
    }

    var body: some View {
        let found = (models ?? []).filter { search.isEmpty || $0.name.localizedStandardContains(search) }
        let fits = found.filter(suits)
        SettingsForm(title) {
            if ai.providers.count > 1 {
                Picker("Provider", selection: $provider) {
                    ForEach(ai.providers) { Text(verbatim: ai.name(of: $0.id)).tag($0.id) }
                }
            }
            if let recipient { Section { warning(recipient) } }
            if job != .chat {
                Section { option("", selected: chosen.isEmpty) { Text(job == .picks ? "Same as the chat" : "Off") } }
            }
            if models == nil { LoadingOrFailed(failure: unreachable).listRowBackground(Color.clear) }
            else if found.isEmpty { Section { Text(search.isEmpty ? "This server has no models yet" : "No model has this name").foregroundStyle(.muted) } }
            if !fits.isEmpty { Section("Suitable") { ForEach(fits, content: row) } }
            if fits.count < found.count {
                Section("Made for something else") { ForEach(found.filter { !suits($0) }, content: row).disabled(true) }
            }
        }
        .searchable(text: $search, prompt: "Model")
        .autocorrectionDisabled()
        .toolbar {
            ToolbarItem(placement: .confirmationAction) { ConfirmButton("Save", action: save).disabled(busy || (job == .chat && chosen.isEmpty)) }
        }
        .task(id: provider) { await load() }
        .onChange(of: provider) { chosen = ai.jobs[job].provider == provider ? ai.jobs[job].model : "" }
        .failureAlert($failure)
    }

    /// Who gets to read along, unless it runs at home.
    private var recipient: String? {
        guard let url = ai.providers.first(where: { $0.id == provider })?.url, ai.preset(for: url)?.local != true else { return nil }
        return ai.label(url)
    }

    private func warning(_ recipient: String) -> some View {
        Label {
            switch job {
            case .chat: Text("Questions, ratings and moods go to \(recipient), and the diary with its notes from everyone who lets the chat read it.")
            case .picks: Text("Everyone's titles, ratings and moods go to \(recipient), but no notes or names.")
            case .embed: Text("Questions and the descriptions of titles go to \(recipient).")
            }
        } icon: { Image(systemName: "exclamationmark.triangle").foregroundStyle(.orange) }
        .font(.subheadline)
    }

    private func suits(_ model: AISetup.Model) -> Bool { job == .embed ? model.embed : model.chat }

    private func row(_ model: AISetup.Model) -> some View {
        option(model.name, selected: chosen == model.name) {
            VStack(alignment: .leading, spacing: 2) {
                Text(verbatim: model.name)
                HStack(spacing: 6) {
                    if let size = model.size { Text(verbatim: size) }
                    if model.chat { Text("Chat") }
                    if model.embed { Text("Search by meaning") }
                }
                .font(.footnote).foregroundStyle(.muted)
            }
        }
    }

    private func option(_ model: String, selected: Bool, @ViewBuilder label: () -> some View) -> some View {
        Button { chosen = model } label: {
            HStack {
                label()
                Spacer()
                if selected { Image(systemName: "checkmark").fontWeight(.semibold).foregroundStyle(.tint) }
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }

    private func load() async {
        (models, unreachable) = (nil, nil)
        do { models = try await session.get("ai/providers/\(provider)/models") } catch {
            if !error.isCancellation { unreachable = Failure(error) { Task { await load() } } }
        }
    }

    private func save() {
        busy = true
        Task {
            do {
                let new = ["provider": chosen.isEmpty ? "" : provider, "model": chosen]
                changed(try await session.post("ai", ["jobs": [job.rawValue: new]]))
                dismiss()
            } catch { failure = Failure(error) }
            busy = false
        }
    }
}
