# Minlu Studio

A native mobile 3D creation studio for Android and iOS. The app is designed for landscape use and is built with Expo / React Native and Three.js.

## Current foundation
- Native Android and iOS app project (not a website).
- Landscape-first workspace with a 3D viewport.
- Independent game projects with a bottom-left create button and project-name dialog.
- Each new game starts with an otherwise empty scene and a Spawn Point.
- Switch between saved projects; each project stores its own scene and script.
- Add Box, Sphere, and Cylinder primitives.
- Scene Explorer and object selection.
- Editable position, rotation, and scale values.
- Scene updates without remounting the 3D viewport for every edit.
- Local project save and automatic recovery using device storage.
- Luau text editor foundation.

## Build
- Install dependencies with `npm install`.
- Start the development app with `npx expo start`.
- Android APK preview build: `eas build --platform android --profile preview`.
- iOS build: `eas build --platform ios --profile production` (requires Apple Developer account and Apple signing).

## Important implementation status
This is the initial native editor foundation, not a complete Roblox Studio replacement. Luau execution, Roblox account sign-in, live Roblox profile/avatar retrieval, Roblox place-file compatibility, cloud collaboration, asset pipeline, and Roblox publishing are not implemented. The Spawn Point is currently a scene object; Roblox-style character movement and a connected Roblox play session are not implemented. The Save control writes the current scene and script to the app's local device storage. Automatic saving also runs after edits. Portable project-file import/export is not implemented yet.

The app is not an official Roblox product and does not claim to provide Roblox Studio's proprietary capabilities.


## Project management update
- Rename an existing game project by pressing and holding its project tab.
- Manual Save preserves the full project list and updates the active project.
