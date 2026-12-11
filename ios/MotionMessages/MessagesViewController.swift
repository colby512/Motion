import Messages
import SwiftUI
import Supabase

// iMessage extension (NOT YET COMPILED). Lets someone drop a Motion card into an iMessage
// conversation: their live check-in, a hang's RSVP link, or a gang's group-chat link.
// The bubble text stays generic; tapping it opens Motion, where Postgres (RLS) decides who
// sees the details. This extension never posts by itself: the person taps Send.
final class MessagesViewController: MSMessagesAppViewController {
  override func willBecomeActive(with conversation: MSConversation) {
    super.willBecomeActive(with: conversation)
    let host = UIHostingController(rootView: PickerView { [weak self] item in self?.insert(item, into: conversation) })
    addChild(host)
    host.view.frame = view.bounds
    host.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    view.addSubview(host.view)
    host.didMove(toParent: self)
  }

  private func insert(_ item: ShareItem, into conversation: MSConversation) {
    let layout = MSMessageTemplateLayout()
    layout.caption = item.caption        // generic, e.g. "I'm out right now"
    layout.subcaption = "Open in Motion"
    let message = MSMessage(session: conversation.selectedMessage?.session ?? MSSession())
    message.layout = layout
    message.url = item.url               // /c/<id>, /e/<token> or /join/<code>
    conversation.insert(message) { error in if let error { print("Motion insert failed: \(error)") } }
    requestPresentationStyle(.compact)
  }
}

struct ShareItem: Identifiable { let id: String; let title: String; let caption: String; let url: URL }

struct PickerView: View {
  let onPick: (ShareItem) -> Void
  @State private var items: [ShareItem]?
  @State private var error: String?
  private let base = "https://motion-triad-wealth.vercel.app"

  var body: some View {
    List {
      if let error { Text(error).foregroundStyle(.red) }
      if let items {
        if items.isEmpty { Text("Nothing to send yet. Check in, plan a hang or make a group link in Motion.").foregroundStyle(.secondary) }
        ForEach(items) { item in Button(item.title) { onPick(item) }.frame(minHeight: 44) }
      } else { ProgressView() }
    }
    .task { await load() }
  }

  private struct Row: Decodable { let id: String; let title: String?; let rsvp_token: String?; let code: String?; let name: String?; let max_uses: Int? }

  private func load() async {
    do {
      // Session is shared with the main app through an App Group keychain (see ios/README.md).
      let uid = try await supabase.auth.session.user.id
      let checkIns: [Row] = try await supabase.from("check_ins").select("id")
        .eq("host_id", value: uid).is("ended_at", value: nil).gt("ends_at", value: Date().ISO8601Format()).execute().value
      let hangs: [Row] = try await supabase.from("events").select("id, title").eq("host_id", value: uid).execute().value
      var out = checkIns.map { ShareItem(id: "c" + $0.id, title: "My check-in", caption: "I'm out right now", url: URL(string: "\(base)/c/\($0.id)")!) }
      for h in hangs {
        // Only hangs whose host turned on the RSVP link can be shared outside the gang.
        let token: String? = try? await supabase.rpc("event_rsvp_link", params: ["p_event_id": h.id]).execute().value
        if let token { out.append(ShareItem(id: "e" + h.id, title: "Hang: \(h.title ?? "")", caption: h.title ?? "A hang", url: URL(string: "\(base)/e/\(token)")!)) }
      }
      items = out
    } catch { self.error = "Sign in to Motion first, then try again." }
  }
}
