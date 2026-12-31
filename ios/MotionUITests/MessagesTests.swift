import XCTest

/// The whole path on a simulator: sign in, open Motion in a chat, jump to the app to check in, come back,
/// tap "1 more", and find the game link in the message box. Uses the synthetic demo host, which
/// other people and tests share, so it only ever stops check-ins that carry its own words.
final class MessagesTests: XCTestCase {
  private let app = XCUIApplication()
  private let messages = XCUIApplication(bundleIdentifier: "com.apple.MobileSMS")

  override func setUp() { continueAfterFailure = false }

  func testStopsOnlyItsOwnCheckIns() {
    signIn()
    addTeardownBlock { @MainActor in self.app.activate(); self.stopSharing(); self.stopSharing("Test: someone else") }
    app.buttons["Check in"].tap()
    checkIn("Test: someone else")
    stopSharing()
    XCTAssertTrue(app.staticTexts["Test: someone else"].exists, "another check-in by the same host is left alone")
  }

  func testGameLinkLandsInAGroupChat() {
    signIn()
    keep("a-home")
    stopSharing()
    addTeardownBlock { @MainActor in self.app.activate(); self.stopSharing() }

    if app.buttons["Stop sharing"].exists {
      // Someone else is using the demo host right now, so the panel can't say "not checked in". Leave theirs
      // running and check in from the app: the panel follows the newest check-in, which is this one.
      app.buttons["Check in"].tap()
      checkIn()
      messages.launch()
      openChat()
      openMotionPanel()
    } else {
      // Not checked in yet: the panel says so, and its button opens the app on the check-in form.
      messages.launch()
      openChat()
      openMotionPanel()
      XCTAssertTrue(messages.staticTexts["You’re not checked in"].waitForExistence(timeout: 30))
      keep("d-not-live")
      messages.buttons["Check in"].tap()
      XCTAssertTrue(app.wait(for: .runningForeground, timeout: 15), "the button opens Motion")
      checkIn()

      // Back in the same chat, the panel has caught up.
      messages.activate()
      dismissWelcome()
    }
    keep("d-back")
    let one = messages.buttons["1 more"]
    // iOS may have closed the panel meanwhile. If it's still there, it has to update by itself.
    if !one.waitForExistence(timeout: 20), !messages.staticTexts["You’re not checked in"].exists { openMotionPanel() }
    XCTAssertTrue(one.waitForExistence(timeout: 20), "the panel sees the check-in made in the app")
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

  private func signIn() {
    app.launch()
    if app.buttons["Hana"].waitForExistence(timeout: 15) { app.buttons["Hana"].tap() }
    XCTAssertTrue(app.buttons["Check in"].waitForExistence(timeout: 20), "signed in")
  }

  // Apple's own "what's new" sheets, which a fresh simulator can show on any launch or return.
  private func dismissWelcome() {
    let next = messages.buttons.matching(NSPredicate(format: "label IN {'Continue', 'OK', 'Not Now'}")).firstMatch
    for _ in 0..<8 {
      guard next.waitForExistence(timeout: 4) else { return }
      next.tap()
      sleep(1)
    }
  }

  private func openChat() {
    let chat = messages.cells.firstMatch
    XCTAssertTrue(chat.waitForExistence(timeout: 20), "a conversation to open")
    dismissWelcome()
    keep("b-messages")
    XCTAssertTrue(chat.isHittable, messages.debugDescription)
    chat.tap()
  }

  private func checkIn(_ words: String = "Test: iMessage") {
    let spot = app.buttons.matching(NSPredicate(format: "label CONTAINS 'Spot'")).firstMatch
    XCTAssertTrue(spot.waitForExistence(timeout: 10))
    spot.tap()
    app.buttons["Pickleball courts"].tap()
    let gang = app.switches["Sports"]
    XCTAssertTrue(gang.waitForExistence(timeout: 10))
    gang.switches.firstMatch.exists ? gang.switches.firstMatch.tap() : gang.tap()
    let why = app.textFields["Need a fourth"]
    why.tap()
    why.typeText(words)
    keep("a-check-in")
    app.buttons["Share"].tap()
    XCTAssertTrue(app.staticTexts[words].firstMatch.waitForExistence(timeout: 20), "checked in")
  }

  private func stopSharing(_ words: String = "Test: iMessage") {
    let stop = app.cells.containing(.staticText, identifier: words).buttons["Stop sharing"].firstMatch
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
