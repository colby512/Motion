import Foundation

/// How many people a live check-in still needs. `taken` counts guests and friends who said they're coming.
struct Game: Decodable, Equatable {
  let spots: Int
  let taken: Int
  let closed_at: Date?
  var left: Int { max(0, spots - taken) }
  var isOpen: Bool { closed_at == nil && left > 0 }
}

/// The words that go in the message box. The link goes last, so Messages can show its preview.
/// A game never names the place: a group chat can hold people the host didn't pick, so the page shows it only to
/// people who take a spot. A planned hang's page shows its place to anyone with the link, and the panel says so.
enum Invite {
  static func game(left: Int, code: String) -> String {
    "We need \(left == 1 ? "one more" : "\(left) more") right now. First to tap is in: \(webBase)/g/\(code)"
  }
  static func hang(title: String, token: UUID) -> String {
    "\(title). Are you in? \(webBase)/e/\(token.uuidString.lowercased())"
  }
}
