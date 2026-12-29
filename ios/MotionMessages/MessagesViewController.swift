import Messages
import SwiftUI

// Motion inside a group chat. The host says how many more people they need, and an ordinary
// message with a game link lands in the message box. It is text, not an app card, because a card
// needs Motion on the other person's phone and a link opens for everyone.
// Nothing is sent from here: the person taps Send.
final class MessagesViewController: MSMessagesAppViewController {
  private let model = GamePanelModel(service: LiveGameService())

  override func viewDidLoad() {
    super.viewDidLoad()
    model.insert = { [weak self] text in try await self?.insert(text) }
    model.openApp = { [weak self] in self?.extensionContext?.open(URL(string: "motion://checkin")!) }
    let host = UIHostingController(rootView: GamePanel(model: model))
    addChild(host)
    host.view.frame = view.bounds
    host.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    view.addSubview(host.view)
    host.didMove(toParent: self)
    // iOS usually closes the panel on a trip to Motion to check in. If it didn't, catch up.
    NotificationCenter.default.addObserver(forName: .NSExtensionHostWillEnterForeground, object: nil, queue: .main) { [weak self] _ in
      Task { @MainActor in await self?.model.load() }
    }
  }

  override func willBecomeActive(with conversation: MSConversation) {
    super.willBecomeActive(with: conversation)
    Task { await model.load() }
  }

  private func insert(_ text: String) async throws {
    guard let conversation = activeConversation else { throw GameError.noConversation }
    try await conversation.insertText(text)
    requestPresentationStyle(.compact)
  }
}
