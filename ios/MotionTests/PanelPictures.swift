import SwiftUI
import Vision
import XCTest
@testable import MotionApp

/// Draws the panel in every state, light and dark, at the height Messages gives it.
/// CI keeps the pictures, and each one is read back: it has to show the words that state is for.
@MainActor
final class PanelPictures: XCTestCase {
  func testDrawEveryState() async throws {
    let folder = URL(fileURLWithPath: "/tmp/motion-pictures", isDirectory: true)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let open = Game(spots: 3, taken: 1, closed_at: nil), full = Game(spots: 1, taken: 1, closed_at: nil)

    let states: [(String, FakeService, (GamePanelModel) async -> Void, [String])] = [
      ("1-ask", FakeService(checkIn: .sample()), { _ in }, ["How many more do you need", "only after they take a spot"]),
      ("2-inserted", FakeService(checkIn: .sample()), { await $0.ask(for: 1) }, ["in your message box", "spot open"]),
      ("3-open", FakeService(checkIn: .sample(game: open)), { _ in }, ["2 spots open", "Add the link to this chat"]),
      ("4-full", FakeService(checkIn: .sample(game: full)), { _ in }, ["Your game is full"]),
      ("5-not-live", FakeService(checkIn: nil), { _ in }, ["not checked in", "Check in where you are"]),
      ("6-signed-out", FakeService(checkIn: nil), { _ in }, ["Sign in to Motion", "Open Motion"]),
      ("7-offline", FakeService(checkIn: nil), { _ in }, ["Something went wrong", "Try again"]),
      ("8-hang", FakeService(checkIn: nil), { _ in }, ["Taco Tuesday", "sees the place"]),
    ]
    states[5].1.loadError = GameError.signedOut
    states[6].1.loadError = URLError(.notConnectedToInternet)
    states[7].1.planned = [Hang(id: UUID(), title: "Taco Tuesday", token: UUID())]

    for (name, service, act, words) in states {
      let model = GamePanelModel(service: service), box = FakeBox()
      model.box = box
      await model.load()
      await act(model)
      withExtendedLifetime(box) {}  // the model holds it weakly
      for style in [UIUserInterfaceStyle.light, .dark] {
        let png = try await picture(GamePanel(model: model), style: style, size: CGSize(width: 390, height: 300))
        try png.write(to: folder.appendingPathComponent("\(name)-\(style == .dark ? "dark" : "light").png"))
        let seen = try read(png)
        for phrase in words {
          XCTAssertTrue(seen.contains(plain(phrase)), "\(name), \(style == .dark ? "dark" : "light"): no “\(phrase)” in \(seen)")
        }
      }
    }
  }

  func testABlankPanelReadsAsNothing() async throws {
    let blank = try await picture(Token.bg, style: .light, size: CGSize(width: 390, height: 300))
    XCTAssertEqual(try read(blank), "")
  }

  /// What a person would read in the picture, as bare letters and digits.
  private func read(_ png: Data) throws -> String {
    let request = VNRecognizeTextRequest()
    try VNImageRequestHandler(data: png).perform([request])
    return plain((request.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined())
  }
  private func plain(_ text: String) -> String { text.lowercased().filter { $0.isLetter || $0.isNumber } }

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
