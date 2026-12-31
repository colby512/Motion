import SwiftUI

// Fits the short panel above the keyboard area first: the question and its three buttons are
// visible without scrolling. Colors mirror the tokens in web/src/index.css.
struct GamePanel: View {
  let model: GamePanelModel

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        content
        if case .live = model.phase {} else { note }
        if !model.hangs.isEmpty { hangs }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(16)
    }
    .background(Token.bg)
    .tint(Token.accent)
  }

  @ViewBuilder private var content: some View {
    switch model.phase {
    case .loading:
      ProgressView("Looking for your check-in").frame(maxWidth: .infinity, minHeight: 120)
    case .signedOut:
      message("Sign in to Motion", "Open Motion, sign in, then come back to this chat.", "Open Motion") { model.openApp() }
    case .notLive:
      message("You’re not checked in", "Check in where you are, then open Motion in this chat again.", "Check in") { model.openApp() }
    case .failed(let why):
      message("Something went wrong", why, "Try again") { Task { await model.load() } }
    case .live(let checkIn):
      live(checkIn)
    }
  }

  private func message(_ title: String, _ detail: String, _ action: String, _ go: @escaping () -> Void) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(title).font(.title3.bold())
      Text(detail).font(.subheadline).foregroundStyle(Token.text2)
      Button(action, action: go).buttonStyle(PrimaryButton()).padding(.top, 8)
    }
  }

  @ViewBuilder private func live(_ checkIn: LiveCheckIn) -> some View {
    let open = checkIn.game?.isOpen == true
    VStack(alignment: .leading, spacing: 4) {
      Text("\(checkIn.place), until \(checkIn.endsAt.formatted(date: .omitted, time: .shortened))")
        .font(.footnote).foregroundStyle(Token.text2)
      Text(title(checkIn.game)).font(.title3.bold())
    }
    note
    if open {
      // Once it's in the box, a second tap would only add it twice.
      if model.note?.isError != false {
        Button("Add the link to this chat") { Task { await model.sendAgain() } }
          .buttonStyle(PrimaryButton()).disabled(model.busy)
      }
      Text("Need a different number?").font(.subheadline.weight(.semibold))
    }
    HStack(spacing: 8) {
      ForEach(1...3, id: \.self) { n in
        Button("\(n) more") { Task { await model.ask(for: n) } }
          .buttonStyle(ChoiceButton()).disabled(model.busy)
      }
    }
    Text("Friends don’t need Motion. They see where you are only after they take a spot.")
      .font(.footnote).foregroundStyle(Token.text2)
  }

  @ViewBuilder private var note: some View {
    if let note = model.note {
      Label(note.text, systemImage: note.isError ? "exclamationmark.circle" : "checkmark.circle")
        .font(.footnote)
        .foregroundStyle(note.isError ? Token.danger : Token.success)
        .accessibilityIdentifier("note")
    }
  }

  private func title(_ game: Game?) -> String {
    guard let game else { return "How many more do you need?" }
    if game.isOpen { return game.left == 1 ? "1 spot open" : "\(game.left) spots open" }
    return game.closed_at == nil ? "Your game is full. Need more?" : "Link closed. Need more?"
  }

  private var hangs: some View {
    VStack(alignment: .leading, spacing: 8) {
      VStack(alignment: .leading, spacing: 4) {
        Text("Or send a planned hang").font(.subheadline.weight(.semibold))
        Text("Anyone who opens this link sees the place and time.").font(.footnote).foregroundStyle(Token.text2)
      }
      ForEach(model.hangs) { hang in
        Button(hang.title) { Task { await model.send(hang) } }
          .buttonStyle(ChoiceButton()).disabled(model.busy)
      }
    }
  }
}

private struct PrimaryButton: ButtonStyle {
  @Environment(\.isEnabled) private var enabled
  func makeBody(configuration: Configuration) -> some View {
    configuration.label.font(.body.weight(.semibold))
      .frame(maxWidth: .infinity, minHeight: 48)
      .foregroundStyle(enabled ? Token.onAccent : Token.text2)
      .background(enabled ? Token.accent : Token.raised, in: .rect(cornerRadius: 12))
      .opacity(configuration.isPressed ? 0.85 : 1)
  }
}

private struct ChoiceButton: ButtonStyle {
  @Environment(\.isEnabled) private var enabled
  func makeBody(configuration: Configuration) -> some View {
    configuration.label.font(.body.weight(.semibold))
      .lineLimit(1).padding(.horizontal, 12)
      .frame(maxWidth: .infinity, minHeight: 44)
      .foregroundStyle(enabled ? Token.text : Token.text2)
      .background(configuration.isPressed ? Token.raised : Token.surface, in: .rect(cornerRadius: 12))
      .overlay(RoundedRectangle(cornerRadius: 12).stroke(Token.control))
      .contentShape(.rect)
  }
}

enum Token {
  static let bg = pair(0xF6F7F9, 0x0F1115), surface = pair(0xFFFFFF, 0x171A20), raised = pair(0xEEF0F4, 0x20242C)
  static let text = pair(0x12151B, 0xF2F4F7), text2 = pair(0x4A5261, 0xB4BAC5), control = pair(0x8A92A0, 0x5E6673)
  static let accent = pair(0x2F5BEA, 0x7C9BFF), onAccent = pair(0xFFFFFF, 0x0F1115)
  static let success = pair(0x1E7B45, 0x5FCB8B), danger = pair(0xB42318, 0xFF8A80)

  private static func pair(_ light: UInt32, _ dark: UInt32) -> Color {
    Color(UIColor { UIColor(hex: $0.userInterfaceStyle == .dark ? dark : light) })
  }
}
private extension UIColor {
  convenience init(hex: UInt32) {
    self.init(red: CGFloat(hex >> 16 & 0xFF) / 255, green: CGFloat(hex >> 8 & 0xFF) / 255, blue: CGFloat(hex & 0xFF) / 255, alpha: 1)
  }
}
