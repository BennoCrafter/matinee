import SwiftUI

nonisolated struct EntryDraft: Equatable, Sendable {
    var date: String?
    var rating: Int?
    var moods: [String]
    var note: String
    var tags: [String]
    var fields: [String: String]

    init(_ entry: Entry) {
        date = entry.date
        rating = entry.rating
        moods = entry.moods
        note = entry.note
        tags = entry.tags
        fields = entry.fields
    }

    var hasDetails: Bool {
        rating != nil || !moods.isEmpty || !note.isEmpty || !tags.isEmpty || fields.values.contains { !$0.isEmpty }
    }

    mutating func add(tags typed: String) {
        for tag in typed.split(separator: ",").map({ $0.trimmingCharacters(in: .whitespaces) }) where !tag.isEmpty && !tags.contains(tag) {
            tags.append(tag)
        }
    }

    var body: [String: Any] {
        ["date": date as Any? ?? NSNull(), "rating": rating as Any? ?? NSNull(), "moods": moods, "note": note, "tags": tags, "fields": fields]
    }
}

/// Details of an entry that is already in the diary. Everything is optional and saves itself.
struct EntrySheet: View {
    let entry: Entry
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @Environment(\.dismiss) private var dismiss
    @State private var draft: EntryDraft
    @State private var saved: EntryDraft
    @State private var saving: Task<Void, Never>?
    @State private var failure: Failure?
    @State private var newTag = ""
    @State private var deleting = false
    @State private var deleted = false
    @State private var deleteFailure: Failure?

    init(entry: Entry) {
        self.entry = entry
        _draft = State(initialValue: EntryDraft(entry))
        _saved = State(initialValue: EntryDraft(entry))
    }

    var body: some View {
        NavigationStack {
            EntryForm(entry: entry, draft: $draft, newTag: $newTag) {
                session.opening = entry.title
                dismiss()
            } more: {
                Section {
                    Button("Delete entry", systemImage: "trash", role: .destructive) {
                        if draft.hasDetails { deleting = true } else { delete() }
                    }
                    .foregroundStyle(.red)
                    .confirmationDialog("Delete this entry?", isPresented: $deleting, titleVisibility: .visible) {
                        Button("Delete entry", role: .destructive, action: delete)
                    } message: {
                        Text("Your rating, moods and note go with it.")
                    }
                }
                .listRowBackground(palette.card.color)
            }
            .toolbar {
                ToolbarItem(placement: .principal) { state }
                ToolbarItem(placement: .confirmationAction) { ConfirmButton("Done") { dismiss() } }
            }
            .failureAlert($deleteFailure)
        }
        .modifier(EntryDetents())
        .task(id: draft) {
            guard draft != saved else { return }
            try? await Task.sleep(for: .milliseconds(600))
            if !Task.isCancelled { save() }
        }
        .onDisappear {
            draft.add(tags: newTag)
            if !deleted, draft != saved { save(closing: true) }
        }
    }

    @ViewBuilder private var state: some View {
        if let failure {
            Button { save() } label: {
                Label("Not saved. Try again", systemImage: "exclamationmark.triangle").labelStyle(.titleAndIcon)
            }
            .font(.footnote.bold()).foregroundStyle(.red)
            .accessibilityHint(failure.text)
        } else {
            Label("In your diary", systemImage: "checkmark").labelStyle(.titleAndIcon)
                .font(.footnote.weight(.semibold)).foregroundStyle(.muted)
        }
    }

    /// One after the other, so that an older state never overwrites a newer one.
    private func save(closing: Bool = false) {
        let draft = draft, previous = saving
        saving = Task {
            await previous?.value
            do {
                let _: Entry = try await session.post("entries/\(entry.id)", draft.body)
                saved = draft
                failure = nil
                session.revision += 1
            } catch {
                failure = Failure(error)
                if closing { session.unsaved = .init(id: entry.id, draft: draft, error: error) }
            }
        }
    }

    private func delete() {
        Task {
            await saving?.value
            do {
                try await session.delete("entries/\(entry.id)")
                deleted = true
                session.revision += 1
                dismiss()
            } catch {
                deleteFailure = Failure(error, retry: delete)
            }
        }
    }
}

/// The form for logging a film, a season or a whole show, or an episode there is something to say about.
struct NewEntrySheet: View {
    let entry: Entry
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @Environment(\.dismiss) private var dismiss
    @State private var whole: Bool?
    @State private var draft: EntryDraft
    @State private var newTag = ""
    @State private var discarding = false
    @State private var busy = false
    @State private var failure: Failure?

    init(new: NewEntry) {
        entry = new.entry
        _whole = State(initialValue: new.whole)
        _draft = State(initialValue: EntryDraft(new.entry))
    }

    private var isTouched: Bool { draft.hasDetails || !newTag.isEmpty }

    var body: some View {
        NavigationStack {
            EntryForm(entry: entry, draft: $draft, newTag: $newTag, whole: $whole)
                .navigationTitle("New entry")
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Cancel", systemImage: "xmark", role: .cancel) { if isTouched { discarding = true } else { dismiss() } }
                            .confirmationDialog("Discard this entry?", isPresented: $discarding, titleVisibility: .visible) {
                                Button("Discard", role: .destructive) { dismiss() }
                            }
                    }
                    ToolbarItem(placement: .confirmationAction) { ConfirmButton("Save entry", action: save).disabled(busy) }
                }
                .failureAlert($failure)
        }
        .modifier(EntryDetents())
        .interactiveDismissDisabled(isTouched || busy)
    }

    private func save() {
        draft.add(tags: newTag)
        newTag = ""
        busy = true
        var body = draft.body
        body["title"] = entry.title.id
        if let season = entry.season { body["season"] = season }
        if let episode = entry.episode { body["episode"] = episode }
        body["previous"] = whole == true
        Task {
            do {
                let logged: Logged = try await session.post("log", body)
                session.chat.replace(logged.entry.title)
                session.revision += 1
                dismiss()
            } catch { failure = Failure(error, retry: save) }
            busy = false
        }
    }
}

private struct EntryDetents: ViewModifier {
    func body(content: Content) -> some View {
        content
            .presentationDetents([.medium, .large])
            .presentationDragIndicator(.visible)
            .presentationContentInteraction(.scrolls)
    }
}

/// What there is to say about an entry, old or new.
private struct EntryForm<More: View>: View {
    var entry: Entry
    @Binding var draft: EntryDraft
    @Binding var newTag: String
    @Binding var whole: Bool?
    /// Leads to the page of the title.
    var open: (() -> Void)?
    var more: More
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    /// Comes back when the date is switched on again.
    @State private var lastDate = Day.text(.now)

    var body: some View {
        Form {
            Section { header }
                .listRowBackground(Color.clear)
                .listRowInsets(.init(top: 4, leading: 4, bottom: 4, trailing: 4))

            Section {
                Toggle(isOn: Binding { draft.date != nil } set: { draft.date = $0 ? lastDate : nil }) {
                    Text("Watched on")
                    if draft.date == nil { Text("No date") }
                }
                if let date = draft.date.flatMap(Day.date) {
                    DatePicker("Date", selection: Binding { date } set: { lastDate = Day.text($0); draft.date = lastDate }, in: ...Date.now, displayedComponents: .date)
                }
                if let whole { Toggle("Mark all episodes as seen", isOn: Binding { whole } set: { self.whole = $0 }) }
            }
            .listRowBackground(palette.card.color)

            Section {
                RatingControl(rating: $draft.rating)
                MoodPicker(chosen: $draft.moods)
            }
            .listRowBackground(Color.clear)
            .listRowSeparator(.hidden)
            .listRowInsets(.init(top: 4, leading: 0, bottom: 4, trailing: 0))

            Section {
                TextField("Note", text: $draft.note, axis: .vertical).lineLimit(3 ... 12)
            }
            .listRowBackground(palette.card.color)

            if let fields = session.meta?.fields, !fields.isEmpty {
                Section {
                    ForEach(fields) { field in
                        FieldRow(field: field, value: Binding { draft.fields[field.key] ?? "" } set: { draft.fields[field.key] = $0 })
                    }
                }
                .listRowBackground(palette.card.color)
            }

            Section("Tags") {
                ForEach(draft.tags, id: \.self) { Text($0) }
                    .onDelete { draft.tags.remove(atOffsets: $0) }
                TextField("Add a tag", text: $newTag)
                    .submitLabel(.done)
                    .onSubmit {
                        draft.add(tags: newTag)
                        newTag = ""
                    }
            }
            .listRowBackground(palette.card.color)

            more
        }
        .animation(.default, value: draft.date == nil)
        .listSectionSpacing(.compact)
        .contentMargins(.top, 0, for: .scrollContent)
        .scrollDismissesKeyboard(.interactively)
        .modifier(ThemedForm())
        .navigationBarTitleDisplayMode(.inline)
        .onAppear { if let date = draft.date { lastDate = date } }
    }

    @ViewBuilder private var header: some View {
        let words = HStack(spacing: 14) {
            Poster(card: entry.title, size: .w185, radius: 8).frame(width: 52)
            VStack(alignment: .leading, spacing: 2) {
                Text(entry.title.title).font(.title3.bold()).multilineTextAlignment(.leading)
                if let part = entry.part { part.font(.subheadline).foregroundStyle(.muted) }
            }
            Spacer(minLength: 0)
            if open != nil { Image(systemName: "chevron.forward").font(.footnote.bold()).foregroundStyle(.muted) }
        }
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
        if let open {
            Button(action: open) { words }.buttonStyle(.plain).accessibilityHint("Opens the title page")
        } else {
            words
        }
    }
}

extension EntryForm {
    init(entry: Entry, draft: Binding<EntryDraft>, newTag: Binding<String>, open: @escaping () -> Void, @ViewBuilder more: () -> More) {
        self.init(entry: entry, draft: draft, newTag: newTag, whole: .constant(nil), open: open, more: more())
    }
}

extension EntryForm where More == EmptyView {
    init(entry: Entry, draft: Binding<EntryDraft>, newTag: Binding<String>, whole: Binding<Bool?>) {
        self.init(entry: entry, draft: draft, newTag: newTag, whole: whole, open: nil, more: EmptyView())
    }
}

private struct MoodPicker: View {
    @Binding var chosen: [String]
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @ScaledMetric private var width = 66

    var body: some View {
        let own = session.me?.settings.moods ?? []
        // Moods of older entries stay visible after they left the person's set.
        let moods = own + chosen.filter { emoji in !own.contains { $0.emoji == emoji } }.map { .init(emoji: $0, label: "") }
        LazyVGrid(columns: [GridItem(.adaptive(minimum: width), spacing: 6)], spacing: 6) {
            ForEach(moods, id: \.emoji) { mood in
                let on = chosen.contains(mood.emoji)
                Button {
                    if on { chosen.removeAll { $0 == mood.emoji } } else { chosen.append(mood.emoji) }
                } label: {
                    VStack(spacing: 2) {
                        Text(mood.emoji).font(.title).scaleEffect(on && !reduceMotion ? 1.15 : 1)
                        Text(LocalizedStringKey(mood.label)).font(.caption).lineLimit(1).minimumScaleFactor(0.7)
                            .foregroundStyle(on ? palette.text.color : palette.muted.color)
                    }
                    .frame(maxWidth: .infinity).padding(.vertical, 8)
                    .background(on ? palette.line.color : .clear, in: .rect(cornerRadius: 14))
                    .contentShape(.rect)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(mood.label.isEmpty ? Text(mood.emoji) : Text(LocalizedStringKey(mood.label)))
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        .animation(reduceMotion ? nil : .bouncy(duration: 0.35, extraBounce: 0.2), value: chosen)
        .sensoryFeedback(.selection, trigger: chosen)
    }
}

private struct FieldRow: View {
    var field: Meta.Field
    @Binding var value: String

    var body: some View {
        LabeledContent {
            HStack {
                TextField(LocalizedStringKey(field.label), text: $value, prompt: Text(verbatim: "–")).multilineTextAlignment(.trailing)
                if !field.suggest.isEmpty {
                    Menu("Earlier answers", systemImage: "chevron.up.chevron.down") {
                        ForEach(field.suggest, id: \.self) { text in Button(text) { value = text } }
                    }
                    .labelStyle(.iconOnly).imageScale(.small)
                }
            }
        } label: { Text(LocalizedStringKey(field.label)) }
    }
}
