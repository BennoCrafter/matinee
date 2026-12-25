import Kingfisher
import SwiftUI

/// Always next to the name, so VoiceOver skips it.
struct Avatar: View {
    var id: Int
    var name: String
    var picture: String?
    var size: CGFloat = 32
    @Environment(Session.self) private var session

    private static let tones: [(ground: UInt32, ink: UInt32)] = [
        (0xEAB02F, 0x2B1A10), (0x1F5A6E, 0xFFFAEA), (0xF2705A, 0x2B1A10), (0x9F293A, 0xFFFAEA),
    ]

    var body: some View {
        let tone = Self.tones[id % Self.tones.count]
        ZStack {
            color(tone.ground)
            Text(verbatim: name.prefix(1).uppercased()).font(.system(size: size * 0.45, weight: .black, design: .rounded)).foregroundStyle(color(tone.ink))
            if let picture, let server = session.server, let url = URL(string: server.absoluteString + picture) {
                KFImage(url).fade(duration: 0.2).resizable().scaledToFill()
            }
        }
        .frame(width: size, height: size)
        .clipShape(.circle)
        .accessibilityHidden(true)
    }

    private func color(_ hex: UInt32) -> Color {
        Color(red: Double(hex >> 16 & 255) / 255, green: Double(hex >> 8 & 255) / 255, blue: Double(hex & 255) / 255)
    }
}
