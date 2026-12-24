#if DEBUG
import SwiftUI

/// With the launch argument `-stayInApp YES` links are shown instead of opened, so that a UI test never leaves the app.
struct LinkGuard: ViewModifier {
    @State private var link: URL?

    func body(content: Content) -> some View {
        if UserDefaults.standard.bool(forKey: "stayInApp") {
            content
                .environment(\.openURL, OpenURLAction { link = $0; return .handled })
                .overlay(alignment: .top) {
                    Text(verbatim: link?.absoluteString ?? "").font(.system(size: 6)).accessibilityIdentifier("link")
                }
        } else {
            content
        }
    }
}
#endif
