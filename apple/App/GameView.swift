import SwiftUI
import WebKit
#if os(iOS)
import AVFoundation
#endif

/// The game itself: index.html from the repository, served from the app bundle under sutin://game/.
/// A custom scheme gives the page a stable origin, so localStorage (the save) persists between launches.
struct GameView {
    static let start = URL(string: "sutin://game/index.html")!

    func makeWebView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(GameFiles(), forURLScheme: "sutin")
        config.userContentController.add(context.coordinator, name: "sutin")
        config.mediaTypesRequiringUserActionForPlayback = []
        #if os(iOS)
        config.allowsInlineMediaPlayback = true
        #endif
        let web = GameWebView(frame: .zero, configuration: config)
        web.isInspectable = true
        #if os(iOS)
        web.isOpaque = false
        web.backgroundColor = .black
        web.scrollView.isScrollEnabled = false
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.underPageBackgroundColor = .black
        #else
        web.setValue(false, forKey: "drawsBackground")
        #endif
        // Paint the page night-dark from the first frame, so a load never flashes white.
        config.userContentController.addUserScript(WKUserScript(
            source: "document.documentElement.style.background='#05070d'", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #if DEBUG
        // In debug builds, page errors and console.error reach the Xcode console as "sutin-js:".
        let hook = "window.addEventListener('error',e=>webkit.messageHandlers.sutin.postMessage({type:'log',m:String(e.message)+' @'+e.lineno}));"
            + "(()=>{const o=console.error;console.error=(...a)=>{try{webkit.messageHandlers.sutin.postMessage({type:'log',m:a.join(' ')})}catch(_){};o(...a)}})();"
        config.userContentController.addUserScript(WKUserScript(source: hook, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #endif
        web.navigationDelegate = context.coordinator
        #if os(iOS)
        // iOS can leave WebAudio silent after the app goes to the background. Tell the page directly,
        // so it rebuilds its AudioContext on return even if visibilitychange never arrives.
        let center = NotificationCenter.default
        center.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak web] _ in
            web?.evaluateJavaScript("window.__sutinAudio&&window.__sutinAudio.sleep()", completionHandler: nil)
        }
        center.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak web] _ in
            try? AVAudioSession.sharedInstance().setActive(true)
            web?.evaluateJavaScript("window.__sutinAudio&&window.__sutinAudio.wake()", completionHandler: nil)
        }
        #endif
        web.load(URLRequest(url: Self.start))
        return web
    }

    func makeCoordinator() -> Bridge { Bridge() }
}

#if os(iOS)
extension GameView: UIViewRepresentable {
    func makeUIView(context: Context) -> WKWebView { makeWebView(context: context) }
    func updateUIView(_ view: WKWebView, context: Context) {}
}
#else
extension GameView: NSViewRepresentable {
    func makeNSView(context: Context) -> WKWebView { makeWebView(context: context) }
    func updateNSView(_ view: WKWebView, context: Context) {}
}
#endif

#if os(iOS)
/// The page runs edge to edge, under the Dynamic Island, but CSS env(safe-area-inset-*) reads 0 inside SwiftUI.
/// This view passes the window's real insets to the page as --sa-t, --sa-r, --sa-b and --sa-l.
final class GameWebView: WKWebView {
    private var sent: String?
    private var turning: NSObjectProtocol?
    override func didMoveToWindow() {
        super.didMoveToWindow()
        // A half turn between the two landscapes keeps the size, so layout alone would not notice the island moving.
        guard turning == nil else { return }
        turning = NotificationCenter.default.addObserver(forName: UIDevice.orientationDidChangeNotification, object: nil, queue: .main) { [weak self] _ in
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { self?.setNeedsLayout() }
        }
    }
    /// A new page load forgets the variables: call after each load.
    func resendInsets() { sent = nil; setNeedsLayout() }
    override func layoutSubviews() {
        super.layoutSubviews()
        // A game, not a page: no pinch or double-tap zoom, and snap back if anything zoomed anyway.
        scrollView.minimumZoomScale = 1
        scrollView.maximumZoomScale = 1
        scrollView.pinchGestureRecognizer?.isEnabled = false
        if scrollView.zoomScale != 1 { scrollView.setZoomScale(1, animated: false) }
        guard let insets = window?.safeAreaInsets else { return }
        // Which edge holds the Dynamic Island in landscape ('l' or 'r'), so the game can make it glow
        // when a spell is cast. Only island iPhones have side insets this deep.
        var island = ""
        if UIDevice.current.userInterfaceIdiom == .phone, max(insets.left, insets.right) >= 59 {
            switch window?.windowScene?.effectiveGeometry.interfaceOrientation {
            case .landscapeRight: island = "l"
            case .landscapeLeft: island = "r"
            default: break
            }
        }
        let key = "\(insets)|\(island)"
        guard key != sent else { return }
        sent = key
        evaluateJavaScript("""
            (d=>{const s=d.style;s.setProperty('--sa-t','\(insets.top)px');s.setProperty('--sa-r','\(insets.right)px');\
            s.setProperty('--sa-b','\(insets.bottom)px');s.setProperty('--sa-l','\(insets.left)px');d.dataset.island='\(island)'})(document.documentElement);0
            """)
    }
}
#else
/// On the Mac a key the page did not mark as handled (a held W, A, S or D sends repeats) falls through the
/// responder chain to the window, and the window beeps. A quiet responder right after the web view swallows them;
/// menu shortcuts arrive through performKeyEquivalent and are not affected.
final class GameWebView: WKWebView {
    private let quiet = QuietKeys()
    override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        guard window != nil, nextResponder !== quiet else { return }
        quiet.nextResponder = nextResponder
        nextResponder = quiet
    }
}

final class QuietKeys: NSResponder {
    override func keyDown(with event: NSEvent) {}
    override func keyUp(with event: NSEvent) {}
}
#endif

/// Serves the files of the bundled game folder.
final class GameFiles: NSObject, WKURLSchemeHandler {
    private let root = Bundle.main.url(forResource: "game", withExtension: nil)

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, let root else {
            task.didFailWithError(URLError(.fileDoesNotExist)); return
        }
        let name = url.path.isEmpty || url.path == "/" ? "index.html" : String(url.path.dropFirst())
        let file = root.appendingPathComponent(name)
        guard file.standardizedFileURL.path.hasPrefix(root.standardizedFileURL.path),
              let data = try? Data(contentsOf: file) else {
            task.didFailWithError(URLError(.fileDoesNotExist)); return
        }
        let type: String
        switch file.pathExtension {
        case "html": type = "text/html"
        case "js": type = "text/javascript"
        case "css": type = "text/css"
        case "png": type = "image/png"
        case "woff2": type = "font/woff2"
        default: type = "application/octet-stream"
        }
        let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                       headerFields: ["Content-Type": type + "; charset=utf-8",
                                                      "Content-Length": String(data.count)])!
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}
