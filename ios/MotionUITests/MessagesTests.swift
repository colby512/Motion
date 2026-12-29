import XCTest

/// The whole path on a simulator: sign in, check in, open Messages, tap "1 more" in the Motion panel,
/// and find the game link in the message box. Uses the synthetic demo accounts and stops sharing at the end.
final class MessagesTests: XCTestCase {
  private let app = XCUIApplication()
  private let messages = XCUIApplication(bundleIdentifier: "com.apple.MobileSMS")

  override func setUp() { continueAfterFailure = false }

  func testGameLinkLandsInAGroupChat() {
    app.launch()
    if app.buttons["Hana"].waitForExistence(timeout: 15) { app.buttons["Hana"].tap() }
    XCTAssertTrue(app.buttons["Check in"].waitForExistence(timeout: 20), "signed in")
    keep("a-home")
    checkIn()
    addTeardownBlock { @MainActor in self.stopSharing() }

    messages.launch()
    let chat = messages.cells.firstMatch
    XCTAssertTrue(chat.waitForExistence(timeout: 20), "a conversation to open")
    // A fresh simulator shows a welcome screen over the list first.
    for label in ["Continue", "Not Now", "OK"] where !chat.isHittable && messages.buttons[label].waitForExistence(timeout: 3) {
      messages.buttons[label].tap()
      sleep(1)
    }
    keep("b-messages")
    XCTAssertTrue(chat.isHittable, messages.debugDescription)
    chat.tap()
    openMotionPanel()
    let one = messages.buttons["1 more"]
    XCTAssertTrue(one.waitForExistence(timeout: 30), "the panel sees the check-in made in the app")
    keep("d-panel")
    one.tap()
    XCTAssertTrue(messages.staticTexts["note"].waitForExistence(timeout: 20) || messages.otherElements["note"].exists)
    keep("e-inserted")
    let box = messages.textFields["messageBodyField"].exists ? messages.textFields["messageBodyField"] : messages.textViews.firstMatch
    XCTAssertTrue(box.waitForExistence(timeout: 10))
    let text = box.value as? String ?? ""
    XCTAssertTrue(text.contains("/g/"), "message box holds the link, got: \(text)")
    XCTAssertFalse(text.contains("Pickleball"), "and never the place")
  }

  private func checkIn() {
    app.buttons["Check in"].tap()
    let spot = app.buttons.matching(NSPredicate(format: "label CONTAINS 'Spot'")).firstMatch
    XCTAssertTrue(spot.waitForExistence(timeout: 10))
    spot.tap()
    app.buttons["Pickleball courts"].tap()
    let gang = app.switches["Sports"]
    XCTAssertTrue(gang.waitForExistence(timeout: 10))
    gang.switches.firstMatch.exists ? gang.switches.firstMatch.tap() : gang.tap()
    let why = app.textFields["Need a fourth"]
    why.tap()
    why.typeText("Test: iMessage")
    keep("a-check-in")
    app.buttons["Share"].tap()
    XCTAssertTrue(app.buttons["Stop sharing"].firstMatch.waitForExistence(timeout: 20), "checked in")
  }

  private func stopSharing() {
    app.activate()
    let stop = app.buttons["Stop sharing"].firstMatch
    while stop.waitForExistence(timeout: 5) { stop.tap(); sleep(2) }
  }

  private func openMotionPanel() {
    let plus = messages.buttons.matching(NSPredicate(format: "label IN {'add', 'Add', 'Apps', 'More', 'plus'} OR identifier CONTAINS[c] 'plus'")).firstMatch
    XCTAssertTrue(plus.waitForExistence(timeout: 10), messages.debugDescription)
    plus.tap()
    sleep(1)
    keep("c-drawer")
    let motion = messages.descendants(matching: .any).matching(NSPredicate(format: "label == 'Motion'")).firstMatch
    for _ in 0..<4 where !motion.isHittable { messages.swipeUp(); sleep(1) }
    keep("c-drawer-2")
    XCTAssertTrue(motion.exists, messages.debugDescription)
    motion.tap()
  }

  private func keep(_ name: String) {
    let folder = URL(fileURLWithPath: "/tmp/motion-pictures", isDirectory: true)
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: folder.appendingPathComponent("flow-\(name).png"))
  }
}
