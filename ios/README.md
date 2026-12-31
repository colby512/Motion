# Motion for iPhone

A SwiftUI app and an iMessage extension on the same Supabase backend as the web app. Every access
rule is already in Postgres, so neither adds rules of its own.

**Status:** both build, and CI tries the extension inside Messages on a simulated iPhone
(`.github/workflows/ios.yml`). Neither has run on a real phone yet. Sign-in here is demo accounts only.

## The iMessage extension

In any group chat, the host opens Motion from the app drawer and taps **1 more**, **2 more** or
**3 more**. A message with a game link lands in the message box, and the host taps send. Friends open
the link in their browser and take a spot. They don't need Motion or an account.

- It sends text with a link, not an app card. A card is delivered to the Motion extension on the other
  person's phone, so it's no use to anyone who doesn't have Motion.
- A game message never names the place. People see it only after they take a spot.
- It never sends anything by itself.
- The host has to be checked in. If they aren't, the extension opens the app to do that first,
  and they open Motion in the chat again afterwards.
- Planned hangs with a guest link turned on can be sent the same way. Their page shows the place and time to
  anyone who opens the link, before they answer, and the panel says so.
- WhatsApp has no equivalent, so it uses the web app's share links instead.

Game links open `/g/<code>` on the web app, so that page has to be live first.

## Put it on your phone

1. Open `Motion.xcodeproj` in Xcode 16 or later.
2. In `Config/Motion.xcconfig`, set `MOTION_BUNDLE_ID` to one you own and `DEVELOPMENT_TEAM` to your team ID.
3. Pick your phone, run **MotionApp**, and sign in.
4. In Messages, open a chat, tap **+**, then **Motion**.

The app and the extension share one sign-in through the App Group named in that file. Xcode registers it
for you with automatic signing. It needs no Keychain Sharing capability: on iOS an App Group is also a
keychain access group.

## Layout

- `MotionApp/`: sign in, check in, see what's happening now, stop sharing
- `MotionMessages/`: the extension's one view controller
- `Shared/`: the backend client, the panel, and the words that get sent
- `MotionTests/`: the panel's logic, plus a picture of every state, read back to check its words
- `MotionUITests/`: the whole path through Messages

## Later

- Push to a gang when someone checks in, opt-in.
- Arrival prompts for spots the user explicitly turns on. A prompt only ever *asks*. It never checks
  anyone in by itself, and no location leaves the phone.
