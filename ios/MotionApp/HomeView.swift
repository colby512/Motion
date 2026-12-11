import SwiftUI
import Supabase

struct HomeView: View {
  let onSignOut: () -> Void
  @State private var live: [CheckIn]?
  @State private var error: String?
  @State private var sharing = false
  @State private var me: UUID?

  var body: some View {
    NavigationStack {
      List {
        Section("Happening now") {
          if let live {
            if live.isEmpty { Text("Nobody you know is out right now.").foregroundStyle(.secondary) }
            ForEach(live) { c in
              VStack(alignment: .leading, spacing: 4) {
                Text(c.spot?.name ?? "A spot").font(.headline)
                Text(c.message)
                Text(c.ends_at, style: .relative).font(.footnote.monospacedDigit()).foregroundStyle(.secondary)
                if c.host_id == me {
                  Button("Stop sharing", role: .destructive) { Task { await stop(c.id) } }.frame(minHeight: 44)
                }
              }
            }
          } else { ProgressView() }
        }
        if let error { Text(error).foregroundStyle(.red) }
      }
      .navigationTitle("Motion")
      .toolbar { Button("Sign out") { Task { try? await supabase.auth.signOut(); onSignOut() } } }
      .safeAreaInset(edge: .bottom) {
        Button { sharing = true } label: { Text("Check in").frame(maxWidth: .infinity, minHeight: 44) }
          .buttonStyle(.borderedProminent).padding()
      }
      .sheet(isPresented: $sharing, onDismiss: { Task { await load() } }) { CheckInSheet() }
      .task { await load() }
      .refreshable { await load() }
    }
  }

  private func load() async {
    do {
      me = try await supabase.auth.session.user.id
      live = try await supabase.from("check_ins").select(checkInSelect)
        .is("ended_at", value: nil).gt("ends_at", value: Date().ISO8601Format())
        .execute().value
      error = nil
    } catch { self.error = "Couldn't load: \(error.localizedDescription)" }
  }
  private func stop(_ id: UUID) async {
    do {
      try await supabase.from("check_ins").update(["ended_at": Date().ISO8601Format()]).eq("id", value: id).execute()
      await load()
    } catch { self.error = "Couldn't stop sharing: \(error.localizedDescription)" }
  }
}
