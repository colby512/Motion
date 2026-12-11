# Motion for iPhone (starter, NOT YET COMPILED)

SwiftUI client on the same Supabase backend as the web app. Every access rule is
already in Postgres (RLS + `share_check_in`), so this app adds no rules of its own.

**Status:** written without Xcode; it has never been compiled or run. Treat it as a
starting point. Verify on a Mac before relying on it.

Scope, in the order from the product plan:
1. Manual check-ins (this starter): sign in, pick a spot, pick gangs (nothing
   preselected), duration, preview who can see it, share; see what's happening now; stop sharing.
2. Later: opt-in push to a gang when someone checks in.
3. Later: optional on-device arrival prompts for spots the user explicitly enables.
   A geofence only ever *asks*; it never checks anyone in by itself, and no location leaves the phone.

## Build
1. Xcode 16+, new iOS App project named `MotionApp`, SwiftUI, iOS 17.
2. File → Add Package Dependencies → `https://github.com/supabase/supabase-swift` (product `Supabase`).
3. Replace the generated Swift files with the ones in `MotionApp/`.
4. Run. It uses the publishable key only (never a secret or service_role key).

## iMessage extension (`MotionMessages/`, NOT YET COMPILED)
Add an **iMessage Extension** target named `MotionMessages` to the same Xcode project and
replace its view controller with `MotionMessages/MessagesViewController.swift`. Put the
`supabase` client in a file shared by both targets, and turn on the same App Group for both,
with the client's auth storage pointed at that group's keychain, so the extension sees the app's sign-in.

What it sends: the bubble says only "I'm out right now" or the hang title; the link opens
Motion, where the database decides who sees the details. It never sends anything without the
person tapping Send. WhatsApp has no equivalent extension point for friend group chats, so
WhatsApp uses the web app's prefilled share links instead.
