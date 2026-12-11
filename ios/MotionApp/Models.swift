import Foundation

struct Spot: Decodable, Identifiable, Hashable { let id: UUID; let name: String }
struct Gang: Decodable, Identifiable, Hashable { let id: UUID; let name: String }
struct Named: Decodable { let display_name: String? ; let name: String? }
struct CheckIn: Decodable, Identifiable {
  let id: UUID
  let host_id: UUID
  let message: String
  let ends_at: Date
  let spot: Named?
  let host: Named?
}

let checkInSelect = "id, host_id, message, ends_at, spot:spots(name), host:profiles!check_ins_host_id_fkey(display_name)"
