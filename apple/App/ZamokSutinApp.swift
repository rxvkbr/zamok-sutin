import SwiftUI

@main
struct ZamokSutinApp: App {
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            GameView()
                .ignoresSafeArea()
                .background(Color.black)
            #if os(iOS)
                .statusBarHidden()
                .persistentSystemOverlays(.hidden)
            #endif
        }
        #if os(macOS)
        .defaultSize(width: 1280, height: 800)
        #endif
        .onChange(of: phase) { _, newPhase in
            #if os(iOS)
            CastleActivity.shared.sceneChanged(newPhase)
            #endif
        }
    }
}
