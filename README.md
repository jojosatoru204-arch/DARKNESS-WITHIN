# DARKNESS WITHIN — Web M2 (Performance Update)

## Current build
- Landscape-first, full-screen mobile layout with portrait rotate guidance.
- Low-poly 3D environment with simple, readable materials.
- Performance profile: no real-time shadows, reduced geometry, capped pixel ratio, lightweight lighting and throttled interaction raycasts.
- Stable first-person movement with analog mobile joystick and right-side camera drag.
- Desktop keyboard and mouse controls.
- Run, crouch, flashlight, pickup, note reading, inventory and evidence.
- Locked front door with a physical movement blocker until it is opened.
- Pause, resume and restart menu.

## Run locally
Requires internet for Three.js 0.170.0 from jsDelivr. Serve this folder over HTTP:
`python -m http.server 8000`
Open `http://localhost:8000`. Do not open `index.html` as a file URL.

## Controls
Mobile landscape: left joystick moves; drag the right half of the scene to look; RUN hold; CROUCH and LIGHT toggle; INTERACT; BAG/EVIDENCE; pause button.
Desktop: WASD/arrows, mouse drag, Shift run, Ctrl crouch, F flashlight, E/Enter interact, Esc pause/close.

## Gameplay test
1. Start and move with the left joystick.
2. Drag the right side to rotate the camera.
3. Pick up the brass key by aiming at it and pressing INTERACT.
4. Read the folded note near the house.
5. Use the key to unlock and open the front door.

## Chapter 01 progression
1. Find the brass key at the roadside.
2. Read the warning note.
3. Unlock the house and enter the interior.
4. Listen to the radio to discover the Room 03 lead.
5. Inspect the family photograph to complete Chapter 01.

The house now contains a furnished low-poly interior, warm flickering practical light, a radio clue and a photograph clue. These additions use simple geometry and do not rely on high-resolution textures.

## Known limits
This is still a playable prototype milestone, not the complete horror game. It has not been instrumented or device-tested on every Android browser. Performance depends on device/GPU and browser. Story chapters, audio, save slots, puzzles and endings are future work.
