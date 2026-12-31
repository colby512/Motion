import XCTest
@testable import MotionApp

final class InviteTests: XCTestCase {
  func testLinkIsLastSoMessagesCanPreviewIt() {
    let text = Invite.game(left: 1, code: "abc-123_x")
    XCTAssertEqual(text, "We need one more right now. First to tap is in: \(webBase)/g/abc-123_x")
    XCTAssertTrue(Invite.game(left: 3, code: "c").hasPrefix("We need 3 more"))
  }

  func testGameCounts() {
    XCTAssertTrue(Game(spots: 3, taken: 1, closed_at: nil).isOpen)
    XCTAssertFalse(Game(spots: 1, taken: 1, closed_at: nil).isOpen)
    XCTAssertFalse(Game(spots: 3, taken: 1, closed_at: .now).isOpen)
  }
}

@MainActor
final class GamePanelModelTests: XCTestCase {
  func testAskingPutsTheLinkInTheMessageAndNeverThePlace() async {
    let service = FakeService(checkIn: .sample())
    let model = GamePanelModel(service: service)
    let box = FakeBox()
    model.box = box
    await model.load()
    await model.ask(for: 2)
    XCTAssertEqual(box.inserted, [Invite.game(left: 2, code: "code-2")])
    XCTAssertFalse(box.inserted[0].contains("Pickleball courts"))
    XCTAssertEqual(model.note?.isError, false)
    guard case .live(let now) = model.phase else { return XCTFail("still live") }
    XCTAssertEqual(now.game?.left, 2)
  }

  func testSendingAgainKeepsTheSameLinkAndCount() async {
    let service = FakeService(checkIn: .sample(game: Game(spots: 3, taken: 1, closed_at: nil)))
    let model = GamePanelModel(service: service)
    let box = FakeBox()
    model.box = box
    await model.load()
    await model.sendAgain()
    XCTAssertEqual(box.inserted, [Invite.game(left: 2, code: "same-code")])
    XCTAssertEqual(service.opened, [])
  }

  func testAFailedTapSaysSoAndInsertsNothing() async {
    let service = FakeService(checkIn: .sample())
    service.failsToOpen = true
    let model = GamePanelModel(service: service)
    let box = FakeBox()
    model.box = box
    await model.load()
    await model.ask(for: 1)
    XCTAssertEqual(box.inserted, [])
    XCTAssertEqual(model.note?.isError, true)
    XCTAssertFalse(model.busy)
  }

  func testAPanelThatHasGoneNeverClaimsAnInsert() async {
    let model = GamePanelModel(service: FakeService(checkIn: .sample(game: Game(spots: 3, taken: 1, closed_at: nil))))
    model.box = FakeBox()  // weak, so it's gone at once
    await model.load()
    await model.sendAgain()
    XCTAssertEqual(model.note?.isError, true)
    await model.ask(for: 1)
    XCTAssertEqual(model.note?.isError, true)
    await model.send(Hang(id: UUID(), title: "Taco Tuesday", token: UUID()))
    XCTAssertEqual(model.note?.isError, true)
  }

  func testSignedOutNotLiveAndOffline() async {
    let service = FakeService(checkIn: nil)
    let model = GamePanelModel(service: service)
    await model.load()
    XCTAssertEqual(model.phase, .notLive)
    service.loadError = GameError.signedOut
    await model.load()
    XCTAssertEqual(model.phase, .signedOut)
    service.loadError = URLError(.notConnectedToInternet)
    await model.load()
    guard case .failed = model.phase else { return XCTFail("offline should say so") }
  }
}

/// The extension reads the sign-in the app saved, through the App Group alone.
final class SharedSignInTests: XCTestCase {
  func testTheAppGroupIsAKeychainGroupAndOthersAreRefused() throws {
    let ours = try XCTUnwrap(appGroup)
    XCTAssertEqual(save(in: ours), errSecSuccess)
    XCTAssertEqual(save(in: ours + ".not-ours"), errSecMissingEntitlement)
  }

  private func save(in group: String) -> OSStatus {
    let item = [kSecClass: kSecClassGenericPassword, kSecAttrService: "motion.test", kSecAttrAccount: "test",
                kSecAttrAccessGroup: group] as [CFString: Any]
    SecItemDelete(item as CFDictionary)
    defer { SecItemDelete(item as CFDictionary) }
    return SecItemAdd(item.merging([kSecValueData: Data("x".utf8)]) { $1 } as CFDictionary, nil)
  }
}

@MainActor
final class FakeBox: MessageBox {
  var inserted: [String] = []
  func insert(_ text: String) async throws { inserted.append(text) }
}

final class FakeService: GameService {
  var checkIn: LiveCheckIn?
  var planned: [Hang] = []
  var loadError: Error?
  var failsToOpen = false
  var opened: [Int] = []
  init(checkIn: LiveCheckIn?) { self.checkIn = checkIn }

  func liveCheckIn() async throws -> LiveCheckIn? { if let loadError { throw loadError }; return checkIn }
  func hangs() async throws -> [Hang] { planned }
  func open(_ id: UUID, more: Int) async throws -> String {
    if failsToOpen { throw URLError(.timedOut) }
    opened.append(more)
    let taken = checkIn?.game?.taken ?? 0
    checkIn?.game = Game(spots: taken + more, taken: taken, closed_at: nil)
    return "code-\(more)"
  }
  func code(_ id: UUID) async throws -> String? { "same-code" }
}

extension LiveCheckIn {
  static func sample(game: Game? = nil) -> LiveCheckIn {
    LiveCheckIn(id: UUID(), place: "Pickleball courts", endsAt: .now.addingTimeInterval(2700), game: game)
  }
}
