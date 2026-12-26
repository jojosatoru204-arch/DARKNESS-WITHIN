# DARKNESS WITHIN — Web M2

## Included
- Stylized 3D Hollow Creek environment and moonlit road.
- First-person movement, camera look, run, crouch and flashlight.
- Mobile joystick, right-side drag look and interaction button.
- Raycast prompts for interactive objects.
- Hinged front door with a key-locked state.
- Brass key pickup and inventory counter.
- Readable note saved to the evidence list.
- Inventory and evidence inspection panels.

## Run
Requires internet for Three.js CDN. Serve this folder over HTTP:
`python -m http.server 8000`
Then open `http://localhost:8000`. Do not open index.html as a file URL.

## Controls
Mobile: left joystick to move; drag right side to look; RUN hold; CROUCH and LIGHT toggle; INTERACT when prompt appears; BAG/EVIDENCE to inspect.
Desktop: WASD/arrows, mouse drag, Shift, Ctrl, F, E/Enter.

## Test path
1. Start the game.
2. Find the brass key on the roadside stone.
3. Read the folded note near the house.
4. Approach the front door and interact.
5. Door should unlock after collecting the key.

## Verification
This milestone has not yet been run in a real Android browser or measured for FPS.
It is not the complete game: deduction board, persistent saves, audio, chapters 2–5 and endings remain future milestones.
