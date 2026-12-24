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
    /// The season this episode was the last one of.
    @State private var finished: Int?
    @State private var ratesSeason = false
    @State private var height = PresentationDetent.medium

    /// `draft` holds what could not be saved the last time the sheet was open.
    init(entry: Entry, draft: EntryDraft? = nil) {
        self.entry = entry
        _draft = State(initialValue: draft ?? EntryDraft(entry))
        _saved = State(initialValue: EntryDraft(entry))
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    header
                    RatingControl(rating: $draft.rating)
                }
                .listRowBackground(Color.clear)
                .listRowSeparator(.hidden)
                .listRowInsets(.init(top: 4, leading: 4, bottom: 4, trailing: 4))

                Section {
                    MoodPicker(chosen: $draft.moods)
                }
                .listRowBackground(Color.clear)
                .listRowInsets(.init(top: 0, leading: 0, bottom: 0, trailing: 0))

                if let finished {
                    Section {
                        if ratesSeason {
                            VStack(alignment: .leading, spacing: 0) {
                                seasonName(finished).font(.headline)
                                SavedRating(id: entry.title.id, season: finished, rating: nil)
                            }
                        } else {
                            Button("Season finished: rate it too?", systemImage: "star") { withAnimation { ratesSeason = true; height = .large } }
                        }
                    }
                    .listRowBackground(palette.card.color)
                }

                Section {
                    TextField("Note", text: $draft.note, axis: .vertical).lineLimit(3 ... 12)
                }
                .listRowBackground(palette.card.color)

                Section {
                    dateRow
                    ForEach(session.meta?.fields ?? []) { field in
                        FieldRow(field: field, value: Binding { draft.fields[field.key] ?? "" } set: { draft.fields[field.key] = $0 })
                    }
                }
                .listRowBackground(palette.card.color)

                Section("Tags") {
                    ForEach(draft.tags, id: \.self) { Text($0) }
                        .onDelete { draft.tags.remove(atOffsets: $0) }
                    TextField("Add a tag", text: $newTag)
                        .submitLabel(.done)
                        .onSubmit(addTag)
                }
                .listRowBackground(palette.card.color)

                Section {
                    Button("Delete entry", systemImage: "trash", role: .destructive) {
                        if hasDetails { deleting = true } else { delete() }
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
            .contentMargins(.top, 0, for: .scrollContent)
            .scrollDismissesKeyboard(.interactively)
            .modifier(ThemedForm())
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .principal) { state }
                ToolbarItem(placement: .confirmationAction) { ConfirmButton("Done") { dismiss() } }
            }
            .failureAlert($deleteFailure)
        }
        .presentationDetents([.medium, .large], selection: $height)
        .presentationDragIndicator(.visible)
        .presentationContentInteraction(.scrolls)
        .task {
            guard session.justLogged == entry.id else { return }
            session.justLogged = nil
            let title: Title? = try? await session.get("titles/\(entry.title.id)")
            if let season = title?.seasons.first(where: { $0.n == entry.season }), season.finished, season.rating == nil {
                withAnimation { finished = season.n }
            }
        }
        .task(id: draft) {
            guard draft != saved else { return }
            try? await Task.sleep(for: .milliseconds(600))
            if !Task.isCancelled { save() }
        }
        .onDisappear {
            addTag()
            if !deleted, draft != saved { save(closing: true) }
        }
    }

    private var hasDetails: Bool {
        draft.rating != nil || !draft.moods.isEmpty || !draft.note.isEmpty || !draft.tags.isEmpty || draft.fields.values.contains { !$0.isEmpty }
    }

    private var header: some View {
        Button {
            session.opening = entry.title
            dismiss()
        } label: {
            HStack(spacing: 14) {
                Poster(card: entry.title, size: .w185, radius: 8).frame(width: 52)
                VStack(alignment: .leading, spacing: 2) {
                    Text(entry.title.title).font(.title3.bold()).multilineTextAlignment(.leading)
                    if let part = entry.part { part.font(.subheadline).foregroundStyle(.muted) }
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.forward").font(.footnote.bold()).foregroundStyle(.muted)
            }
            .contentShape(.rect)
            .accessibilityElement(children: .combine)
        }
        .buttonStyle(.plain)
        .accessibilityHint("Opens the title page")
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

    @ViewBuilder private var dateRow: some View {
        if let date = draft.date.flatMap(Day.date) {
            DatePicker("Date", selection: Binding { date } set: { draft.date = Day.text($0) }, in: ...Date.now, displayedComponents: .date)
        } else {
            Button("Add a date", systemImage: "calendar") { draft.date = Day.text(.now) }
        }
    }

    private func addTag() {
        for tag in newTag.split(separator: ",").map({ $0.trimmingCharacters(in: .whitespaces) }) where !tag.isEmpty && !draft.tags.contains(tag) {
            draft.tags.append(tag)
        }
        newTag = ""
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
