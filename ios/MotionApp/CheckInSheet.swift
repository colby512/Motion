import SwiftUI
import Supabase

// Spot -> gang(s) -> note -> duration -> share. Nothing preselected; zero gangs cannot share.
struct CheckInSheet: View {
  @Environment(\.dismiss) private var dismiss
  @State private var spots: [Spot] = []
  @State private var gangs: [Gang] = []
  @State private var spot: Spot?
  @State private var chosen = Set<UUID>()
  @State private var message = ""
  @State private var minutes = 45
  @State private var error: String?

  private var ready: Bool {
    spot != nil && !chosen.isEmpty && !message.trimmingCharacters(in: .whitespaces).isEmpty
  }

  var body: some View {
    NavigationStack {
      Form {
        Section("Where are you?") {
          Picker("Spot", selection: $spot) {
            Text("Pick a spot").tag(Spot?.none)
            ForEach(spots) { Text($0.name).tag(Optional($0)) }
          }
        }
        Section {
          ForEach(gangs) { g in
            Toggle(g.name, isOn: picked(g.id))
          }
        } header: { Text("Who can see it") } footer: { Text("Only the gangs you pick see this, and only until it ends.") }
        Section("Why come?") { TextField("Need a fourth", text: $message) }
        Section("How long?") { Stepper("\(minutes) min", value: $minutes, in: 15...240, step: 15) }
        if let error { Text(error).foregroundStyle(.red) }
      }
      .navigationTitle("Check in")
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
        ToolbarItem(placement: .confirmationAction) {
          Button("Share") { Task { await share() } }
            .disabled(!ready)
        }
      }
      .task { await load() }
    }
  }

  private func picked(_ id: UUID) -> Binding<Bool> {
    Binding(get: { chosen.contains(id) }, set: { on in if on { chosen.insert(id) } else { chosen.remove(id) } })
  }

  private func load() async {
    do {
      let uid = try await supabase.auth.session.user.id
      spots = try await supabase.from("spots").select("id, name").eq("owner_id", value: uid).order("name").execute().value
      gangs = try await supabase.from("circles").select("id, name").eq("owner_id", value: uid).order("name").execute().value
    } catch { self.error = "Couldn't load: \(error.localizedDescription)" }
  }

  private struct ShareArgs: Encodable {
    let p_spot_id: UUID; let p_circle_ids: [UUID]; let p_message: String; let p_invite_note: String?; let p_minutes: Int
  }
  private func share() async {
    guard let spot else { return }
    do {
      // The same RPC the web app uses; Postgres checks the host owns every gang.
      try await supabase.rpc("share_check_in", params: ShareArgs(
        p_spot_id: spot.id, p_circle_ids: Array(chosen), p_message: message, p_invite_note: nil, p_minutes: minutes)).execute()
      dismiss()
    } catch { self.error = "Couldn't share: \(error.localizedDescription)" }
  }
}
