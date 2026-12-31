import Foundation
import Supabase

struct LiveCheckIn: Equatable {
  let id: UUID
  let place: String
  let endsAt: Date
  var game: Game?
}
struct Hang: Equatable, Identifiable {
  let id: UUID
  let title: String
  let token: UUID
}

enum GameError: LocalizedError {
  case signedOut, noConversation
  var errorDescription: String? {
    switch self {
    case .signedOut: "Sign in to Motion first."
    case .noConversation: "Open a conversation first."
    }
  }
}

/// What the iMessage panel needs from the backend. Postgres decides what each call may do.
protocol GameService {
  func liveCheckIn() async throws -> LiveCheckIn?
  func hangs() async throws -> [Hang]
  /// Opens the game link for this many more people, and returns its code.
  func open(_ checkIn: UUID, more: Int) async throws -> String
  func code(_ checkIn: UUID) async throws -> String?
}

struct LiveGameService: GameService {
  private func me() async throws -> UUID {
    do { return try await supabase.auth.session.user.id }
    catch let error as URLError { throw error }
    catch { throw GameError.signedOut }
  }

  func liveCheckIn() async throws -> LiveCheckIn? {
    struct Row: Decodable { let id: UUID; let ends_at: Date; let spot: Named? }
    let rows: [Row] = try await supabase.from("check_ins").select("id, ends_at, spot:spots(name)")
      .eq("host_id", value: try await me()).is("ended_at", value: nil).gt("ends_at", value: Date().ISO8601Format())
      .order("starts_at", ascending: false).limit(1).execute().value
    guard let row = rows.first else { return nil }
    let games: [Game] = try await supabase.from("game_links").select("spots, taken, closed_at")
      .eq("check_in_id", value: row.id).execute().value
    return LiveCheckIn(id: row.id, place: row.spot?.name ?? "Your spot", endsAt: row.ends_at, game: games.first)
  }

  // Only hangs whose host already turned on the guest link.
  func hangs() async throws -> [Hang] {
    struct Row: Decodable { let id: UUID; let title: String }
    let rows: [Row] = try await supabase.from("events").select("id, title")
      .eq("host_id", value: try await me()).gt("starts_at", value: Date().ISO8601Format())
      .order("starts_at").limit(5).execute().value
    var out: [Hang] = []
    for row in rows {
      let token: UUID? = try await supabase.rpc("event_rsvp_link", params: ["p_event_id": row.id]).execute().value
      if let token { out.append(Hang(id: row.id, title: row.title, token: token)) }
    }
    return out
  }

  func open(_ checkIn: UUID, more: Int) async throws -> String {
    struct Args: Encodable { let p_check_in_id: UUID; let p_more: Int }
    return try await supabase.rpc("open_game_link", params: Args(p_check_in_id: checkIn, p_more: more)).execute().value
  }

  func code(_ checkIn: UUID) async throws -> String? {
    try await supabase.rpc("game_link_code", params: ["p_check_in_id": checkIn]).execute().value
  }
}
