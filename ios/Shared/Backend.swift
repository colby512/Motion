import Foundation
import Supabase

// Used by the app and the iMessage extension, so both see the same sign-in.
// Publishable key only. Same project as web/src/supabase.ts.
let supabase = SupabaseClient(
  supabaseURL: URL(string: "https://bwnorshaofnvijeqqqcb.supabase.co")!,
  supabaseKey: "sb_publishable_0s3ONDbwIf4gqZYlJq9DVg_qgCj8ECM",
  options: SupabaseClientOptions(auth: .init(storage: KeychainLocalStorage(service: "motion.auth", accessGroup: appGroup)))
)

/// From Config/Motion.xcconfig, through each target's Info.plist. On iOS an App Group is also a keychain access
/// group, with no Keychain Sharing entitlement: developer.apple.com/documentation/security/sharing-access-to-keychain-items-among-a-collection-of-apps
let appGroup = Bundle.main.object(forInfoDictionaryKey: "MotionAppGroup") as? String

/// Where the web app lives. Guest pages open here.
let webBase = "https://motion-triad-wealth.vercel.app"
