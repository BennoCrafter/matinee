import Kingfisher
import SwiftUI

/// The colours of a poster: one for the palette and nine for the moving background.
nonisolated struct Artwork: Equatable, Sendable {
    var palette: Palette
    var mesh: [Palette.Shade]

    init?(_ image: CGImage) {
        let (w, h) = (24, 36)
        var bytes = [UInt8](repeating: 0, count: w * h * 4)
        guard let context = CGContext(
            data: &bytes, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
            space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
        else { return nil }
        context.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))

        // Colourful pixels weigh more, or grey areas wash the colour out.
        func average(_ xs: Range<Int>, _ ys: Range<Int>) -> OKLCH {
            var sum = SIMD3<Double>.zero, weight = 0.0
            for y in ys {
                for x in xs {
                    let i = (y * w + x) * 4
                    let p = SIMD3(Double(bytes[i]), Double(bytes[i + 1]), Double(bytes[i + 2])) / 255
                    let k = pow(p.max() - p.min(), 2) + 0.0001
                    sum += p * k
                    weight += k
                }
            }
            return OKLCH(rgb: sum / weight)
        }
        palette = Palette(seed: average(0 ..< w, 0 ..< h))
        mesh = (0 ..< 9).map { cell in
            let (x, y) = (cell % 3 * 8, cell / 3 * 12)
            let color = average(x ..< x + 8, y ..< y + 12)
            // The poster decides the hue, the narrow lightness range keeps text readable everywhere.
            return Palette.Shade(
                light: color.with(l: 0.89 + 0.06 * color.l, maxC: 0.075), dark: color.with(l: 0.16 + 0.14 * color.l, maxC: 0.08))
        }
    }

    static func load(_ url: URL?) async -> Artwork? {
        guard let url, let result = try? await KingfisherManager.shared.retrieveImage(with: url) else { return nil }
        return result.image.cgImage.flatMap(Artwork.init)
    }
}

/// Slowly drifting poster colours. Only moves while it can be seen.
struct ArtworkBackground: View {
    var artwork: Artwork?
    @Environment(\.palette) private var palette
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.scenePhase) private var scenePhase
    @State private var visible = false

    var body: some View {
        ZStack {
            palette.background.color
            if let artwork {
                let colors = artwork.mesh.map(\.color)
                TimelineView(.animation(minimumInterval: 1 / 20, paused: still)) { timeline in
                    MeshGradient(width: 3, height: 3, points: Self.points(at: reduceMotion ? 0 : timeline.date.timeIntervalSinceReferenceDate), colors: colors)
                }
                .transition(.opacity)
            }
        }
        .ignoresSafeArea()
        .onAppear { visible = true }
        .onDisappear { visible = false }
        .accessibilityHidden(true)
    }

    private var still: Bool {
        !visible || reduceMotion || scenePhase != .active || ProcessInfo.processInfo.isLowPowerModeEnabled
    }

    private static func points(at time: Double) -> [SIMD2<Float>] {
        func wave(_ speed: Double, _ phase: Double, _ size: Double) -> Float { Float(sin(time * speed + phase) * size) }
        return [
            [0, 0], [0.5 + wave(0.23, 0, 0.2), 0], [1, 0],
            [0, 0.5 + wave(0.19, 1, 0.2)], [0.5 + wave(0.27, 2, 0.22), 0.5 + wave(0.21, 4, 0.2)], [1, 0.5 + wave(0.17, 3, 0.2)],
            [0, 1], [0.5 + wave(0.2, 5, 0.2), 1], [1, 1],
        ]
    }
}
