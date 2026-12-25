import PhotosUI
import SwiftUI

struct PictureSection: View {
    @Environment(Session.self) private var session
    @State private var picked: PhotosPickerItem?
    @State private var busy = false
    @State private var failure: Failure?

    private static let side: CGFloat = 512
    private static let unreadable = APIError(status: 0, message: "This picture can't be opened")

    var body: some View {
        if let me = session.me {
            Section {
                HStack(spacing: 16) {
                    Avatar(id: me.id, name: me.name, picture: me.picture, size: 76)
                    Text(verbatim: me.name).font(.title2.bold())
                    if busy { ProgressView().frame(maxWidth: .infinity, alignment: .trailing) }
                }
                .accessibilityElement(children: .combine)
                PhotosPicker(selection: $picked, matching: .images) { me.picture == nil ? Text("Add a picture") : Text("Change picture") }
                if me.picture != nil { Button("Remove picture", action: remove) }
            }
            .disabled(busy)
            .onChange(of: picked) { _, item in
                guard let item else { return }
                picked = nil // the same one can be picked again
                run { try await session.upload("me/picture", Self.square(item.loadTransferable(type: Data.self)), type: "image/jpeg") }
            }
            .failureAlert($failure)
        }
    }

    private func remove() { run { try await session.remove("me/picture") } }

    private func run(_ change: @escaping () async throws -> Me) {
        busy = true
        Task {
            do {
                let me = try await change()
                withAnimation { session.me = me }
            } catch { if !error.isCancellation { failure = Failure(error) } }
            busy = false
        }
    }

    /// The middle of the picture, small. Drawing it again also drops where it was taken.
    private static func square(_ data: Data?) throws -> Data {
        guard let image = data.flatMap(UIImage.init(data:)), image.size.width > 0, image.size.height > 0 else { throw unreadable }
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        let scale = side / min(image.size.width, image.size.height)
        let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
        return UIGraphicsImageRenderer(size: CGSize(width: side, height: side), format: format).jpegData(withCompressionQuality: 0.88) { context in
            UIColor.white.setFill()
            context.fill(CGRect(x: 0, y: 0, width: side, height: side))
            image.draw(in: CGRect(origin: CGPoint(x: (side - size.width) / 2, y: (side - size.height) / 2), size: size))
        }
    }
}
