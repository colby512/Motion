import Foundation
import Supabase

// Used by the app and the iMessage extension, so both see the same sign-in.
// Publishable key only. Same project as web/src/supabase.ts.
let supabase = SupabaseClient(
  supabaseURL: URL(string: "https://bwnorshaofnvijeqqqcb.supabase.co")!,
  supabaseKey: "sb_publishable_0s3ONDbwIf4gqZYlJq9DVg_qgCj8ECM",
  options: SupabaseClientOptions(auth: .init(storage: KeychainLocalStorage(service: "motion.auth", accessGroup: appGroup)))
)

/// From Config/Motion.xcconfig, through each target's Info.plist.
private let appGroup = Bundle.main.object(forInfoDictionaryKey: "MotionAppGroup") as? String

/// Where the web app lives. Guest pages open here.
let webBase = "https://motion-triad-wealth.vercel.app"
