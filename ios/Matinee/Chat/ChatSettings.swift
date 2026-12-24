import SwiftUI

struct ChatSettingsPage: View {
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @State private var note: String?
    @State private var status: ChatStatus?
    @State private var failure: Failure?

    var body: some View {
        @Bindable var session = session
        let llm = session.meta?.llm == true
        Form {
            Group {
                Section {
                    Toggle("Pick for tonight", isOn: Binding { llm && session.me?.settings.ai == true } set: { on in session.save { $0.ai = on } })
                    if llm, session.me?.settings.ai == true {
                        DatePicker("Choose anew every day at", selection: chooseAt, displayedComponents: .hourAndMinute)
                    }
                } header: {
                    Text("Suggestions on the start page")
                } footer: {
                    if llm { Text("For tonight it gets titles, ratings and moods, never notes or names.").foregroundStyle(.muted) }
                    else { Text("Your server has no language model yet. An admin can set one up in the settings.").foregroundStyle(.muted) }
                }
                Section {
                    Toggle("Show the chat button", isOn: Binding { llm && session.me?.settings.chat == true } set: { on in session.save { $0.chat = on } })
                } header: {
                    Text("Chat")
                }
                Section {
                    Toggle("Read my diary", isOn: session.setting(\.chat_diary, or: true))
                } footer: {
                    Text("It then knows your ratings, moods and notes. Without it, it only knows what you write.").foregroundStyle(.muted)
                }
                Section("In its answers") {
                    Toggle("Only what I can watch now", isOn: session.setting(\.chat_available, or: false))
                    Toggle("Also what I have seen", isOn: session.setting(\.chat_seen, or: false))
                    Picker("Titles per answer", selection: session.setting(\.chat_count, or: 5)) {
                        ForEach([3, 5, 8], id: \.self) { Text($0, format: .number).tag($0) }
                    }
                }
                Section {
                    TextField(
                        "Always keep in mind", text: Binding { note ?? session.me?.settings.chat_note ?? "" } set: { note = String($0.prefix(500)) },
                        prompt: Text("No horror, we watch with kids"), axis: .vertical
                    )
                    .lineLimit(2 ... 8)
                } header: {
                    Text("Always keep in mind")
                }
                if llm, let status { model(status) }
            }
            .listRowBackground(palette.card.color)
            .disabled(!llm)
        }
        .modifier(ThemedForm())
        .navigationTitle("Chat and suggestions")
        .navigationBarTitleDisplayMode(.inline)
        .task { status = try? await session.get("chat/status") }
        .task(id: note) {
            guard note != nil, (try? await Task.sleep(for: .milliseconds(800))) != nil else { return }
            saveNote()
        }
        .onDisappear(perform: saveNote)
        .failureAlert($failure)
        .failureAlert($session.settingsFailure)
    }

    /// Only hours and minutes count; the day is any.
    private var chooseAt: Binding<Date> {
        Binding {
            let time = (session.me?.settings.ai_at ?? "17:00").split(separator: ":").compactMap { Int($0) }
            return Calendar.current.date(bySettingHour: time.first ?? 17, minute: time.last ?? 0, second: 0, of: .now) ?? .now
        } set: { date in
            let time = Calendar.current.dateComponents([.hour, .minute], from: date)
            session.save { $0.ai_at = String(format: "%02d:%02d", time.hour ?? 17, time.minute ?? 0) }
        }
    }

    private func saveNote() {
        guard let note else { return }
        session.save { $0.chat_note = note.trimmingCharacters(in: .whitespacesAndNewlines) }
    }

    private func model(_ status: ChatStatus) -> some View {
        Section {
            let current = status.model
            let models = status.models
            if session.me?.admin == true, !models.isEmpty {
                Picker("Model", selection: Binding { current } set: { choose($0) }) {
                    ForEach(models.contains(current) ? models : [current] + models, id: \.self) { Text(verbatim: $0).tag($0) }
                }
            } else {
                LabeledContent("Model") { Text(verbatim: current) }
            }
            if status.total > 0 {
                LabeledContent("Knows by meaning") { Text("\(status.known) of \(status.total) titles") }
                if status.building {
                    ProgressView(value: Double(min(status.known, status.total)), total: Double(status.total)).accessibilityLabel("Knows by meaning")
                }
            }
        } header: {
            Text("Language model")
        } footer: {
            if session.me?.admin == true, !status.models.isEmpty {
                Text("The model answers everyone in your household.").foregroundStyle(.muted)
            }
        }
    }

    private func choose(_ model: String) {
        guard let before = status?.model else { return }
        status?.model = model
        Task {
            do { try await session.post("plugins", ["ref": "service.llm", "options": ["model": model]]) } catch {
                status?.model = before
                failure = Failure(error)
            }
        }
    }
}
