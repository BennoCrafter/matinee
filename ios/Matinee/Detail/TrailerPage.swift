import SwiftUI
import WebKit

struct TrailerPage: View {
    var trailer: Title.Trailer
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL

    var body: some View {
        NavigationStack {
            ZStack {
                Color.black.ignoresSafeArea()
                player.aspectRatio(16 / 9, contentMode: .fit)
            }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Close", systemImage: "xmark", role: .close) { dismiss() } }
                // Some owners only allow playing there.
                ToolbarItem(placement: .primaryAction) {
                    Button("Open in YouTube") { if let page = trailer.page { openURL(page) } }
                }
            }
        }
        .environment(\.colorScheme, .dark)
        .onAppear { Orientations.rotates = true }
        .onDisappear { Orientations.rotates = false }
    }

    @ViewBuilder private var player: some View {
        if let url = trailer.embed {
            if UserDefaults.standard.bool(forKey: "stayInApp") {
                Text(verbatim: url.absoluteString).font(.footnote).accessibilityIdentifier("trailer")
            } else {
                Player(url: url).accessibilityLabel(trailer.name)
            }
        }
    }
}

private struct Player: UIViewRepresentable {
    var url: URL

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        configuration.preferences.isElementFullscreenEnabled = true
        let view = WKWebView(frame: .zero, configuration: configuration)
        view.isOpaque = false
        view.backgroundColor = .black
        view.scrollView.isScrollEnabled = false
        // YouTube wants to know who embeds it: an app says so with its bundle id as the address, which becomes the referrer.
        let app = URL(string: "https://" + (Bundle.main.bundleIdentifier ?? "").lowercased())
        view.loadHTMLString("""
            <!doctype html><meta name="viewport" content="width=device-width">
            <style>html, body { margin: 0; height: 100%; background: #000 } iframe { border: 0; width: 100%; height: 100% }</style>
            <iframe src="\(url.absoluteString)" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen
                referrerpolicy="strict-origin-when-cross-origin"></iframe>
            """, baseURL: app)
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {}

    static func dismantleUIView(_ view: WKWebView, coordinator: ()) {
        view.loadHTMLString("", baseURL: nil)
    }
}

/// A phone stays upright, except while a trailer plays.
final class Orientations: NSObject, UIApplicationDelegate {
    static var rotates = false {
        didSet {
            for case let scene as UIWindowScene in UIApplication.shared.connectedScenes {
                var controller = scene.keyWindow?.rootViewController
                while let current = controller {
                    current.setNeedsUpdateOfSupportedInterfaceOrientations()
                    controller = current.presentedViewController
                }
            }
        }
    }

    func application(_ application: UIApplication, supportedInterfaceOrientationsFor window: UIWindow?) -> UIInterfaceOrientationMask {
        UIDevice.current.userInterfaceIdiom == .pad ? .all : Self.rotates ? .allButUpsideDown : .portrait
    }
}
