# Minlu Studio

An unofficial, mobile-friendly Roblox-inspired 3D scene editor.

## Current features
- Three.js 3D viewport with orbit controls
- Create Box, Sphere, and Cylinder objects
- Explorer and editable position, rotation, and scale properties
- Luau text editor
- Import and export Minlu project JSON
- Automatic local guest session (no Developer Account signup)
- Automatic local project recovery using browser storage
- Responsive mobile and desktop layout

## Automatic session and data
On first open, Minlu Studio creates a local guest workspace identifier automatically. The workspace is restored on later visits in the same browser profile. Projects are saved in that browser's local storage; use Export to keep a portable backup and Import to restore it elsewhere. Clearing browser data or changing browsers/devices can remove or separate local projects.

This local guest session is not a Roblox login and does not authenticate a Roblox account.

## Run
Open `index.html` in a modern browser with internet access. Three.js is loaded from jsDelivr.

## Current limitations
This is an independent third-party project, not an official Roblox Studio app. The current build does not execute Luau, import/export Roblox place files, connect a Roblox account, access private Roblox account data, or publish experiences to Roblox. Roblox Creator API features require separate implementation using supported APIs and secure authorization.

## License
See LICENSE.
