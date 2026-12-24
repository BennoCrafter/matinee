import SwiftUI
import UIKit

/// A screen of the recap, laid out on 360 by 640 points and drawn `unit` times as big. The shared picture is the same view.
struct SlideView: View {
    static let size = CGSize(width: 360, height: 640)

    var slide: Slide
    var images: [String: UIImage]
    var unit: CGFloat = 1
    /// False before the blocks have come in.
    var shown = true
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        VStack(alignment: .leading, spacing: 15 * unit) {
            ForEach(Array(slide.blocks.enumerated()), id: \.offset) { i, block in
                view(block)
                    .opacity(shown ? 1 : 0)
                    .offset(y: shown || reduceMotion ? 0 : 20 * unit)
                    .animation(shown ? .smooth(duration: 0.5).delay(Double(i) * 0.14) : nil, value: shown)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .padding(.horizontal, 30 * unit).padding(.top, 64 * unit).padding(.bottom, 57 * unit)
        .overlay(alignment: .bottomLeading) {
            if slide.showsName {
                Text(verbatim: "matinee").font(font(13)).padding(.leading, 30 * unit).padding(.bottom, 24 * unit).accessibilityHidden(true)
            }
        }
        .frame(width: Self.size.width * unit, height: Self.size.height * unit)
        .foregroundStyle(slide.tone.text)
        // The screen is a picture that gets shared, so it looks the same for everyone; VoiceOver reads it.
        .dynamicTypeSize(.large)
        .accessibilityElement(children: .combine)
    }

    private func font(_ size: CGFloat, _ weight: Font.Weight = .heavy) -> Font {
        .system(size: size * unit, weight: weight, design: .rounded)
    }

    @ViewBuilder private func view(_ block: Slide.Block) -> some View {
        switch block {
        case .kicker(let text): text.font(font(17))
        case .big(let text):
            Text(verbatim: text).font(font(Self.fitting(text))).lineSpacing(-4 * unit).lineLimit(2).minimumScaleFactor(0.5)
        case .text(let text): text.font(font(25)).minimumScaleFactor(0.5)
        case .small(let text): text.font(font(16, .semibold)).minimumScaleFactor(0.7)
        case .posters(let items): pictures(items, round: false)
        case .faces(let items): pictures(items, round: true)
        case .months(let values, let names): months(values, names)
        case .rows(let rows): self.rows(rows)
        case .stats(let items): stats(items)
        }
    }

    /// The biggest size at which the longest word still fits on a line: SwiftUI would break it instead.
    static func fitting(_ text: String) -> CGFloat {
        let most: CGFloat = 74
        let base = UIFont.systemFont(ofSize: most, weight: .heavy)
        let font = base.fontDescriptor.withDesign(.rounded).map { UIFont(descriptor: $0, size: most) } ?? base
        let widest = text.split(separator: " ").map { (String($0) as NSString).size(withAttributes: [.font: font]).width }.max() ?? 0
        return min(most, most * 296 / max(widest, 1))
    }

    private func pictures(_ items: [Slide.Picture], round: Bool) -> some View {
        let columns = min(3, items.count)
        let width = min((300 - 12 * CGFloat(columns - 1)) / CGFloat(columns), 156) * unit
        return VStack(alignment: .leading, spacing: 12 * unit) {
            ForEach(Array(stride(from: 0, to: items.count, by: 3)), id: \.self) { start in
                HStack(alignment: .top, spacing: 12 * unit) {
                    ForEach(Array(items[start ..< min(start + 3, items.count)].enumerated()), id: \.offset) { _, item in
                        VStack(alignment: .leading, spacing: 2 * unit) {
                            picture(item, width: width, height: round ? width : width * 1.5)
                                .clipShape(.rect(cornerRadius: round ? width / 2 : 7 * unit)).padding(.bottom, 4 * unit)
                            if items.count > 1, !item.title.isEmpty { Text(verbatim: item.title).font(font(11.5)) }
                            item.caption?.font(font(11.5, .semibold))
                        }
                        .lineLimit(1).frame(width: width, alignment: .leading)
                    }
                }
            }
        }
    }

    private func picture(_ item: Slide.Picture, width: CGFloat, height: CGFloat) -> some View {
        ZStack(alignment: .top) {
            if let image = item.path.flatMap({ images[$0] }) {
                Image(uiImage: image).resizable().scaledToFill()
            } else {
                slide.tone.text.opacity(0.2)
                Text(verbatim: item.title.split(separator: " ").compactMap(\.first).prefix(2).map(String.init).joined())
                    .font(font(width / unit * 0.3)).frame(maxHeight: .infinity)
            }
        }
        .frame(width: width, height: height, alignment: .top)
        .accessibilityHidden(true)
    }

    private func months(_ values: [Int], _ names: [String]) -> some View {
        let most = max(values.max() ?? 1, 1)
        return HStack(alignment: .bottom, spacing: 4 * unit) {
            ForEach(values.indices, id: \.self) { i in
                VStack(spacing: 6 * unit) {
                    RoundedRectangle(cornerRadius: 3.5 * unit)
                        .frame(height: max(3.5, CGFloat(values[i]) / CGFloat(most) * 130 * (shown ? 1 : 0)) * unit)
                        .opacity(values[i] == most ? 1 : 0.45)
                    Text(verbatim: String(names[i].prefix(1))).font(font(12))
                }
                .frame(maxWidth: .infinity)
                .accessibilityElement()
                .accessibilityLabel(Text(verbatim: "\(names[i]) \(values[i])"))
            }
        }
        .frame(height: 155 * unit, alignment: .bottom)
    }

    private func rows(_ rows: [Slide.Row]) -> some View {
        VStack(spacing: 11 * unit) {
            ForEach(rows.indices, id: \.self) { i in
                VStack(alignment: .leading, spacing: 4 * unit) {
                    HStack { rows[i].label; Spacer(); Text(verbatim: "\(rows[i].value)") }.font(font(15)).lineLimit(1)
                    Capsule().frame(width: max(6, 300 * rows[i].share * (shown ? 1 : 0)) * unit, height: 6 * unit)
                }
            }
        }
    }

    private func stats(_ items: [(value: Int, label: Text)]) -> some View {
        Grid(alignment: .leading, horizontalSpacing: 12 * unit, verticalSpacing: 8 * unit) {
            ForEach(Array(stride(from: 0, to: items.count, by: 2)), id: \.self) { start in
                GridRow {
                    ForEach(start ..< min(start + 2, items.count), id: \.self) { i in
                        VStack(alignment: .leading, spacing: 0) {
                            Text(verbatim: "\(items[i].value)").font(font(38))
                            items[i].label.font(font(14, .semibold))
                        }
                        .frame(width: 140 * unit, alignment: .leading)
                    }
                }
            }
        }
    }
}

/// Drawn only when somebody really shares it.
struct SlidePicture: Transferable {
    var slide: Slide
    var images: [String: UIImage]
    var locale: Locale
    var name: String

    static var transferRepresentation: some TransferRepresentation {
        DataRepresentation(exportedContentType: .png) { try await $0.png() }
            .suggestedFileName { $0.name }
    }

    @MainActor func png() throws -> Data {
        let renderer = ImageRenderer(content: SlideView(slide: slide, images: images).background(slide.tone.ground).environment(\.locale, locale))
        renderer.scale = 3
        renderer.isOpaque = true
        guard let data = renderer.uiImage?.pngData() else { throw CocoaError(.fileWriteUnknown) }
        return data
    }
}
