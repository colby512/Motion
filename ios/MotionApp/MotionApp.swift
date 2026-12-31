import SwiftUI
import Supabase

@main
struct MotionApp: App {
  var body: some Scene { WindowGroup { RootView() } }
}

struct RootView: View {
  @State private var signedIn = false
  @State private var checkingIn = false
  var body: some View {
    Group { if signedIn { HomeView(sharing: $checkingIn, onSignOut: { signedIn = false }) } else { SignInView(onSignedIn: { signedIn = true }) } }
      .tint(Token.accent)
      // motion://checkin, from the iMessage extension.
      .onOpenURL { if $0.host() == "checkin" { checkingIn = true } }
      .task { signedIn = (try? await supabase.auth.session) != nil }
  }
}
