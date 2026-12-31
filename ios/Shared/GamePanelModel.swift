import Foundation
import Observation

/// The message box of the chat Motion is open in. Messages owns it, and it can go away at any time.
@MainActor protocol MessageBox: AnyObject {
  func insert(_ text: String) async throws
}

@MainActor @Observable
final class GamePanelModel {
  enum Phase: Equatable { case loading, signedOut, notLive, live(LiveCheckIn), failed(String) }

  private(set) var phase: Phase = .loading
  private(set) var hangs: [Hang] = []
  private(set) var busy = false
  /// Shown under the buttons after an insert or a failed tap.
  private(set) var note: Note?
  struct Note: Equatable { let text: String; let isError: Bool }

  @ObservationIgnored weak var box: MessageBox?
  @ObservationIgnored var openApp: () -> Void = {}
  @ObservationIgnored private let service: GameService

  init(service: GameService) { self.service = service }

  func load() async {
    note = nil
    do {
      let checkIn = try await service.liveCheckIn()
      // A hang that won't load shouldn't take the game away.
      hangs = (try? await service.hangs()) ?? []
      phase = checkIn.map(Phase.live) ?? .notLive
    } catch GameError.signedOut {
      hangs = []
      phase = .signedOut
    } catch {
      phase = .failed("Couldn’t load your check-in. Check your connection.")
    }
  }

  func ask(for more: Int) async {
    guard case .live(let checkIn) = phase else { return }
    await run {
      let code = try await self.service.open(checkIn.id, more: more)
      try await self.insert(Invite.game(left: more, code: code))
    }
  }

  func sendAgain() async {
    guard case .live(let checkIn) = phase, let game = checkIn.game, game.isOpen else { return }
    await run {
      guard let code = try await self.service.code(checkIn.id) else { throw URLError(.cannotFindHost) }
      try await self.insert(Invite.game(left: game.left, code: code))
    }
  }

  func send(_ hang: Hang) async {
    await run { try await self.insert(Invite.hang(title: hang.title, token: hang.token)) }
  }

  private func insert(_ text: String) async throws {
    guard let box else { throw GameError.noConversation }
    try await box.insert(text)
  }

  private func run(_ work: @escaping () async throws -> Void) async {
    guard !busy else { return }
    busy = true
    note = nil
    defer { busy = false }
    do {
      try await work()
      if case .live = phase, let fresh = try? await service.liveCheckIn() { phase = .live(fresh) }
      note = Note(text: "It’s in your message box. Nothing goes out until you tap send.", isError: false)
    } catch {
      note = Note(text: "That didn’t work. Try again.", isError: true)
    }
  }
}
