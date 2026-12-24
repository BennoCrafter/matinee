import AVFoundation
import Kingfisher
import SwiftUI

/// A year for `fullScreenCover(item:)`.
struct RecapYear: Identifiable {
    var id: Int
}

/// A year as a story: tap to go on, every screen can be shared as the picture it is.
struct RecapPage: View {
    var year: Int
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    @Environment(\.locale) private var locale
    @State private var recap: Recap?
    @State private var failure: Failure?

    var body: some View {
        ZStack(alignment: .topTrailing) {
            if let recap, let settings = session.me?.settings {
                Story(year: year, slides: recap.slides(scale: settings.scale, moods: settings.moods, locale: locale))
            } else {
                Slide.Tone.petrol.ground.ignoresSafeArea()
                LoadingOrFailed(failure: failure).frame(maxWidth: .infinity, maxHeight: .infinity)
                Button("Close", systemImage: "xmark") { dismiss() }
                    .labelStyle(.iconOnly).font(.body.bold()).frame(width: 44, height: 44).contentShape(.rect).padding(.trailing, 6)
            }
        }
        .buttonStyle(.plain)
        .foregroundStyle(Slide.Tone.paper).tint(Slide.Tone.paper)
        .environment(\.colorScheme, .dark)
        .statusBarHidden()
        .task { await load() }
    }

    private func load() async {
        failure = nil
        do { recap = try await session.get("recap/\(year)") } catch {
            if !error.isCancellation { failure = Failure(error) { Task { await load() } } }
        }
    }
}

private struct Story: View {
    var year: Int
    var slides: [Slide]
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    @Environment(\.locale) private var locale
    @AppStorage("recapMuted") private var muted = false
    @State private var at = 0
    @State private var images: [String: UIImage] = [:]
    @State private var player: AVAudioPlayer?

    var body: some View {
        let slide = slides[at]
        ZStack(alignment: .top) {
            slide.tone.ground.ignoresSafeArea()
            GeometryReader { space in
                let unit = min(space.size.width / SlideView.size.width, space.size.height / SlideView.size.height)
                Entering { SlideView(slide: slide, images: images, unit: unit, shown: $0) }
                    .id(at)
                    .frame(width: space.size.width, height: space.size.height)
            }
            HStack(spacing: 0) {
                side("Previous screen") { go(-1) }.disabled(at == 0).containerRelativeFrame(.horizontal) { width, _ in width / 3 }
                side(at == slides.count - 1 ? "Close" : "Next screen") { at == slides.count - 1 ? dismiss() : go(1) }
            }
            bar(slide)
        }
        .foregroundStyle(slide.tone.text)
        .task { await loadImages() }
        .task { await startMusic() }
        .onChange(of: muted) { muted ? player?.pause() : play() }
        .onDisappear { player?.stop() }
    }

    private func side(_ label: LocalizedStringKey, _ action: @escaping () -> Void) -> some View {
        Button(action: action) { Color.clear.contentShape(.rect) }.accessibilityLabel(label)
    }

    private func bar(_ slide: Slide) -> some View {
        HStack(spacing: 0) {
            HStack(spacing: 4) {
                ForEach(slides.indices, id: \.self) { Capsule().frame(height: 4).opacity($0 <= at ? 1 : 0.35) }
            }
            .padding(.trailing, 8).accessibilityHidden(true)
            Group {
                Button("Music", systemImage: muted ? "speaker.slash.fill" : "speaker.wave.2.fill") { muted.toggle() }
                    .accessibilityAddTraits(.isToggle).accessibilityValue(muted ? Text("Off") : Text("On"))
                ShareLink(item: SlidePicture(slide: slide, images: images, locale: locale, name: "matinee-\(year)-\(slide.id).png"), preview: SharePreview(Text(verbatim: "matinee \(year)"))) {
                    Label("Share this screen as a picture", systemImage: "square.and.arrow.up")
                }
                Button("Close", systemImage: "xmark") { dismiss() }
            }
            .labelStyle(.iconOnly).font(.body.bold()).frame(width: 44, height: 44).contentShape(.rect)
        }
        .padding(.leading, 16).padding(.trailing, 6).frame(maxWidth: 520)
    }

    private func go(_ step: Int) {
        guard slides.indices.contains(at + step) else { return }
        at += step
        AccessibilityNotification.ScreenChanged().post()
    }

    private func loadImages() async {
        for path in Set(slides.flatMap(\.pictures)) {
            guard let url = session.image(path, .w500) else { continue }
            Task { if let found = try? await KingfisherManager.shared.retrieveImage(with: url) { images[path] = found.image } }
        }
    }

    private func startMusic() async {
        guard let data = try? await session.data("recap/music"), !Task.isCancelled else { return }
        // Ambient: the silent switch counts.
        try? AVAudioSession.sharedInstance().setCategory(.ambient)
        player = try? AVAudioPlayer(data: data)
        player?.numberOfLoops = -1
        player?.volume = 0.6
        if !muted { play() }
    }

    private func play() { player?.play() }
}

/// Starts empty, so the blocks of a new screen have somewhere to come from.
private struct Entering<Content: View>: View {
    @ViewBuilder var content: (Bool) -> Content
    @State private var shown = false

    var body: some View { content(shown).onAppear { shown = true } }
}
