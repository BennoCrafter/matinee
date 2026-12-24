import SwiftUI
import UniformTypeIdentifiers

struct ImportPage: View {
    @Environment(Session.self) private var session
    @Environment(\.palette) private var palette
    @State private var state: ImportState?
    @State private var picking = false
    @State private var uploading = false
    @State private var failure: Failure?
    @State private var polls = 0

    var body: some View {
        Form {
            Group {
                Section {
                    Button("Choose the export", systemImage: "square.and.arrow.down") { picking = true }
                        .disabled(uploading || state?.running == true)
                } footer: {
                    Text("On letterboxd.com: Settings, Data, Export your data. Pick the zip file here. Importing it twice adds nothing twice.").foregroundStyle(.muted)
                }
                if uploading {
                    Section { HStack(spacing: 12) { ProgressView(); Text("Sending the file") } }
                } else if let state {
                    progress(state)
                }
            }
            .listRowBackground(palette.card.color)
        }
        .modifier(ThemedForm())
        .navigationTitle("Import from Letterboxd")
        .navigationBarTitleDisplayMode(.inline)
        .fileImporter(isPresented: $picking, allowedContentTypes: [.zip]) { result in
            switch result {
            case .success(let url): upload(url)
            case .failure(let error): failure = Failure(error)
            }
        }
        .failureAlert($failure)
        .task(id: polls) { await poll() }
    }

    @ViewBuilder private func progress(_ state: ImportState) -> some View {
        Section {
            if state.running {
                ProgressView(value: Double(state.done), total: Double(max(state.total, 1))) {
                    Text("\(state.done) of \(state.total)")
                }
            } else if let error = state.error {
                Label { serverText(error) } icon: { Image(systemName: "exclamationmark.triangle") }.foregroundStyle(.red)
            } else {
                Label("Done", systemImage: "checkmark.circle.fill")
            }
            LabeledContent("Added to your diary") { Text(state.added, format: .number) }
            LabeledContent("Already there") { Text(state.skipped, format: .number) }
            LabeledContent("Put on your watchlist") { Text(state.listed, format: .number) }
        }
        if !state.missing.isEmpty {
            Section {
                DisclosureGroup("Not found: \(state.missing.count)") {
                    ForEach(state.missing, id: \.self) { Text($0) }
                }
            } footer: {
                Text("TMDB doesn't know these titles under this name. You can search for them and log them by hand.").foregroundStyle(.muted)
            }
        }
    }

    private func upload(_ url: URL) {
        uploading = true
        Task {
            defer { uploading = false }
            do {
                let access = url.startAccessingSecurityScopedResource()
                defer { if access { url.stopAccessingSecurityScopedResource() } }
                let size = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
                guard size <= 20 * 1024 * 1024 else { throw APIError(status: 0, message: "This is too big") }
                state = try await session.upload("import/letterboxd", Data(contentsOf: url), type: "application/zip")
                polls += 1
            } catch { failure = Failure(error) }
        }
    }

    private func poll() async {
        while !Task.isCancelled {
            let wasRunning = state?.running == true
            // One lost answer isn't the end of the import.
            do { state = try await session.get("import") } catch {}
            guard state?.running == true else {
                if wasRunning { session.revision += 1 }
                return
            }
            try? await Task.sleep(for: .seconds(1))
        }
    }
}
