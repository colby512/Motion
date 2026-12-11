import SwiftUI
import Supabase

// Publishable key only. Same project as web/src/supabase.ts.
let supabase = SupabaseClient(
  supabaseURL: URL(string: "https://bwnorshaofnvijeqqqcb.supabase.co")!,
  supabaseKey: "sb_publishable_0s3ONDbwIf4gqZYlJq9DVg_qgCj8ECM"
)

@main
struct MotionApp: App {
  var body: some Scene { WindowGroup { RootView() } }
}

struct RootView: View {
  @State private var signedIn = false
  var body: some View {
    Group { if signedIn { HomeView(onSignOut: { signedIn = false }) } else { SignInView(onSignedIn: { signedIn = true }) } }
      .task { signedIn = (try? await supabase.auth.session) != nil }
  }
}
