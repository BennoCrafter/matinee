import AVFoundation

/// Plays all tracks of the server in a random order, then again.
final class RecapMusic: NSObject, AVAudioPlayerDelegate {
    private var player: AVAudioPlayer?
    private var queue: [Int] = []
    private var count = 0
    private var session: Session?
    private var isMuted = false

    func start(in session: Session, muted: Bool) async {
        guard let found: Tracks = try? await session.get("recap/music"), !Task.isCancelled else { return }
        (self.session, isMuted, count) = (session, muted, found.tracks)
        // Heard in silent mode too: the recap has its own switch.
        try? AVAudioSession.sharedInstance().setCategory(.playback)
        await next()
    }

    func mute(_ muted: Bool) {
        isMuted = muted
        if muted { player?.pause() } else { player?.play() }
    }

    /// After the app was in the background.
    func resume() { if !isMuted { player?.play() } }

    func stop() {
        session = nil
        guard let player else { return }
        player.stop()
        self.player = nil
        // Lets other apps go on with theirs.
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    /// Skips files that can't be loaded or played, but asks for each only once in a row.
    private func next() async {
        for _ in 0 ..< count {
            if queue.isEmpty { queue = Array(0 ..< count).shuffled() }
            guard let session else { return }
            guard let data = try? await session.data("recap/music/\(queue.removeFirst())"), let track = try? AVAudioPlayer(data: data) else { continue }
            guard self.session != nil else { return }
            track.delegate = self
            track.numberOfLoops = count == 1 ? -1 : 0
            track.volume = 0.6
            player = track
            if !isMuted { track.play() }
            return
        }
    }

    nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully _: Bool) {
        Task { @MainActor in await next() }
    }
}
