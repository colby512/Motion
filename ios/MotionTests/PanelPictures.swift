import SwiftUI
import XCTest
@testable import MotionApp

/// Draws the panel in every state, light and dark, at the height Messages gives it.
/// CI keeps the pictures. They are for looking at, so nothing here compares pixels.
@MainActor
final class PanelPictures: XCTestCase {
  func testDrawEveryState() async throws {
    let folder = URL(fileURLWithPath: "/tmp/motion-pictures", isDirectory: true)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let open = Game(spots: 3, taken: 1, closed_at: nil), full = Game(spots: 1, taken: 1, closed_at: nil)

    let states: [(String, FakeService, (GamePanelModel) async -> Void)] = [
      ("1-ask", FakeService(checkIn: .sample()), { _ in }),
      ("2-inserted", FakeService(checkIn: .sample()), { await $0.ask(for: 1) }),
      ("3-open", FakeService(checkIn: .sample(game: open)), { _ in }),
      ("4-full", FakeService(checkIn: .sample(game: full)), { _ in }),
      ("5-not-live", FakeService(checkIn: nil), { _ in }),
      ("6-signed-out", FakeService(checkIn: nil), { _ in }),
      ("7-offline", FakeService(checkIn: nil), { _ in }),
      ("8-hang", FakeService(checkIn: nil), { _ in }),
    ]
    states[5].1.loadError = GameError.signedOut
    states[6].1.loadError = URLError(.notConnectedToInternet)
    states[7].1.planned = [Hang(id: UUID(), title: "Taco Tuesday", token: UUID())]

    for (name, service, act) in states {
      let model = GamePanelModel(service: service)
      await model.load()
      await act(model)
      for style in [UIUserInterfaceStyle.light, .dark] {
        let png = try await picture(GamePanel(model: model), style: style, size: CGSize(width: 390, height: 300))
        try png.write(to: folder.appendingPathComponent("\(name)-\(style == .dark ? "dark" : "light").png"))
      }
    }
  }

  private func picture(_ view: some View, style: UIUserInterfaceStyle, size: CGSize) async throws -> Data {
    let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.first as? UIWindowScene)
    let window = UIWindow(windowScene: scene)
    window.frame = CGRect(origin: .zero, size: size)
    window.overrideUserInterfaceStyle = style
    window.rootViewController = UIHostingController(rootView: view.ignoresSafeArea())
    window.isHidden = false
    defer { window.isHidden = true }
    try await Task.sleep(for: .milliseconds(300))
    return UIGraphicsImageRenderer(size: size).pngData { _ in window.drawHierarchy(in: window.bounds, afterScreenUpdates: true) }
  }
}
