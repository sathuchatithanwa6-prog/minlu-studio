# Minlu Studio

A native mobile 3D creation studio for Android and iOS. The app is designed for landscape use and is built with Expo / React Native and Three.js.

## Current foundation
- Native Android and iOS app project (not a website).
- Landscape-first workspace with a 3D viewport.
- Add Box, Sphere, and Cylinder primitives.
- Scene Explorer and object selection.
- Editable position, rotation, and scale values.
- Luau text editor foundation.

## Build
- Install dependencies with `npm install`.
- Start the development app with `npx expo start`.
- Android APK preview build: `eas build --platform android --profile preview`.
- iOS build: `eas build --platform ios --profile production` (requires Apple Developer account and Apple signing).

## Important implementation status
This is the initial native editor foundation, not a complete Roblox Studio replacement. Luau execution, Roblox place-file compatibility, Roblox authentication, cloud collaboration, asset pipeline, and Roblox publishing are not implemented. The current Save control is a placeholder and does not yet write a native project file.

The app is not an official Roblox product and does not claim to provide Roblox Studio's proprietary capabilities.
