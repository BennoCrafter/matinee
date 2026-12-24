import SwiftUI

/// A colour as lightness, colourfulness and hue. Equal lightness looks equally light in every hue, so a fixed
/// lightness for backgrounds and one for text keeps text readable on any theme or poster colour.
nonisolated struct OKLCH: Equatable, Sendable {
    var l, c, h: Double

    init(l: Double, c: Double, h: Double) {
        (self.l, self.c, self.h) = (l, c, h)
    }

    init(rgb: SIMD3<Double>) {
        func linear(_ v: Double) -> Double { v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4) }
        let r = linear(rgb.x), g = linear(rgb.y), b = linear(rgb.z)
        let x = cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
        let y = cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
        let z = cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
        let a = 1.9779984951 * x - 2.4285922050 * y + 0.4505937099 * z
        let bb = 0.0259040371 * x + 0.7827717662 * y - 0.8086757660 * z
        self.init(l: 0.2104542553 * x + 0.7936177850 * y - 0.0040720468 * z, c: hypot(a, bb), h: atan2(bb, a))
    }

    init?(hex: String) {
        guard hex.hasPrefix("#"), hex.count == 7, let v = UInt32(hex.dropFirst(), radix: 16) else { return nil }
        self.init(rgb: [Double(v >> 16 & 255) / 255, Double(v >> 8 & 255) / 255, Double(v & 255) / 255])
    }

    /// The nearest sRGB colour of the same lightness and hue.
    var rgb: SIMD3<Double> {
        var c = c
        while true {
            let a = c * cos(h), b = c * sin(h)
            let x = pow(l + 0.3963377774 * a + 0.2158037573 * b, 3)
            let y = pow(l - 0.1055613458 * a - 0.0638541728 * b, 3)
            let z = pow(l - 0.0894841775 * a - 1.2914855480 * b, 3)
            let linear: SIMD3<Double> = [
                4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z,
                -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
                -0.0041960863 * x - 0.7034186147 * y + 1.7076147010 * z,
            ]
            if c < 0.002 || (linear.min() > -0.001 && linear.max() < 1.001) {
                func gamma(_ v: Double) -> Double {
                    let v = min(max(v, 0), 1)
                    return v <= 0.0031308 ? v * 12.92 : 1.055 * pow(v, 1 / 2.4) - 0.055
                }
                return [gamma(linear.x), gamma(linear.y), gamma(linear.z)]
            }
            c *= 0.94
        }
    }

    func with(l: Double, maxC: Double) -> OKLCH { OKLCH(l: l, c: min(c, maxC), h: h) }

    /// WCAG relative luminance.
    var luminance: Double {
        func linear(_ v: Double) -> Double { v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4) }
        return 0.2126 * linear(rgb.x) + 0.7152 * linear(rgb.y) + 0.0722 * linear(rgb.z)
    }

    func contrast(with other: OKLCH) -> Double {
        let (a, b) = (luminance, other.luminance)
        return (max(a, b) + 0.05) / (min(a, b) + 0.05)
    }
}

/// Everything a screen is painted with, derived from one colour. Same recipe as the web UI.
nonisolated struct Palette: Equatable, Sendable {
    struct Shade: Equatable, Sendable {
        var light, dark: OKLCH

        var color: Color {
            let (light, dark) = (light.rgb, dark.rgb)
            return Color(uiColor: UIColor { traits in
                let v = traits.userInterfaceStyle == .dark ? dark : light
                return UIColor(red: v.x, green: v.y, blue: v.z, alpha: 1)
            })
        }
    }

    var background, card, line, text, muted, accent, onAccent, control: Shade

    init(seed: OKLCH) {
        func shade(_ light: Double, _ lightC: Double, _ dark: Double, _ darkC: Double) -> Shade {
            Shade(light: seed.with(l: light, maxC: lightC), dark: seed.with(l: dark, maxC: darkC))
        }
        background = shade(0.945, 0.028, 0.20, 0.045)
        card = shade(0.98, 0.013, 0.27, 0.045)
        line = shade(0.86, 0.045, 0.38, 0.045)
        text = shade(0.22, 0.02, 0.96, 0.01)
        muted = shade(0.44, 0.035, 0.78, 0.03)
        accent = shade(0.42, 0.13, 0.85, 0.11)
        onAccent = shade(1, 0, 0.2, 0.02)
        control = shade(0.42, 0.13, 0.6, 0.13)
    }

    private init() {
        let grey = OKLCH(rgb: [0.45, 0.45, 0.48])
        self.init(seed: grey)
        background = Shade(light: grey.with(l: 0.975, maxC: 0.002), dark: grey.with(l: 0.18, maxC: 0.004))
        card = Shade(light: grey.with(l: 1, maxC: 0), dark: grey.with(l: 0.235, maxC: 0.006))
        accent = text
    }

    static let neutral = Palette()

    init(hex: String?) {
        self = hex.flatMap(OKLCH.init(hex:)).map(Palette.init(seed:)) ?? .neutral
    }

    static let presets = ["#E07A4F", "#D9A441", "#7A9A7E", "#2F8F83", "#3D5A80", "#5B7CD6", "#8E6BB8", "#A85566"]
}

nonisolated extension EnvironmentValues {
    @Entry var palette = Palette.neutral
}

/// Quiet text. The system's `.secondary` is too pale for small text on tinted backgrounds.
nonisolated struct Muted: ShapeStyle {
    func resolve(in environment: EnvironmentValues) -> Color.Resolved {
        environment.palette.muted.color.resolve(in: environment)
    }
}

extension ShapeStyle where Self == Muted {
    static var muted: Muted { Muted() }
}

extension View {
    /// Once per screen or sheet.
    func themed(_ palette: Palette) -> some View {
        environment(\.palette, palette)
            .foregroundStyle(palette.text.color)
            .tint(palette.accent.color)
    }

    func cardBackground(_ palette: Palette) -> some View {
        background(palette.card.color, in: .rect(cornerRadius: 20))
    }
}

/// Forms keep the system's rows, painted in the palette.
struct ThemedForm: ViewModifier {
    @Environment(\.palette) private var palette

    func body(content: Content) -> some View {
        content
            .scrollContentBackground(.hidden)
            .background(palette.background.color)
            .labeledContentStyle(QuietValue())
            .toggleStyle(Switch())
            .themed(palette)
    }

    private struct QuietValue: LabeledContentStyle {
        func makeBody(configuration: Configuration) -> some View {
            LabeledContent { configuration.content.foregroundStyle(.muted) } label: { configuration.label }
                .labeledContentStyle(.automatic)
        }
    }

    /// The accent is nearly white in dark mode, and so is the switch's knob.
    private struct Switch: ToggleStyle {
        @Environment(\.palette) private var palette

        func makeBody(configuration: Configuration) -> some View {
            Toggle(configuration).toggleStyle(.switch).tint(palette.control.color)
        }
    }
}
