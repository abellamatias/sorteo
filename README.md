# Amigo Invisible (Secret Santa)

A static, zero-dependency, party-game-style Secret Santa web app built with pure HTML, CSS, and vanilla JavaScript. No backend or database is required: the draw is encrypted with the session password and stored inside the shareable URL hash (`#s=...`).

## Features

- **Pure static architecture**: Runs directly from `index.html`, GitHub Pages, or Vercel with zero build steps.
- **Guaranteed derangement**: Uses `crypto.getRandomValues` with rejection sampling so nobody ever draws themselves.
- **Password-protected URL**: Encrypts draw data in the URL fragment using Web Crypto (`PBKDF2` + `AES-GCM`) with a pure-JS authenticated stream cipher fallback for restricted local `file://` contexts.
- **Party-game reveal flow**: Identity confirmation step, suspense roulette animation, 3D card flip reveal, canvas confetti, optional synthesized sound effects, and local "already viewed on this device" markers.

## Deployment

### GitHub Pages
1. Push this repository to GitHub.
2. Open **Settings -> Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch** (`main` / `/ (root)`).

### Vercel
1. Import the repository in Vercel.
2. Keep the default static settings (Framework Preset: **Other**, Build Command: none, Output Directory: `.`).
3. Deploy.
