import SwiftUI
import Supabase

// Demo sign-in with the synthetic accounts; real users would use the email link
// (supabase.auth.signInWithOTP) exactly as the web app does.
struct SignInView: View {
  let onSignedIn: () -> Void
  @State private var error: String?
  private let demo = [("Hana", "host@motion.demo"), ("Sam", "sports@motion.demo"), ("Gia", "games@motion.demo"), ("Oz", "outsider@motion.demo")]
  var body: some View {
    NavigationStack {
      List {
        Section("Sign in as a demo person") {
          ForEach(demo, id: \.1) { name, email in
            Button(name) { Task { await signIn(email) } }.frame(minHeight: 44)
          }
        }
        if let error { Text(error).foregroundStyle(.red) }
      }
      .navigationTitle("Motion")
    }
  }
  private func signIn(_ email: String) async {
    do { try await supabase.auth.signIn(email: email, password: "motion-demo-2026"); onSignedIn() }
    catch { self.error = "Couldn't sign in: \(error.localizedDescription)" }
  }
}
