# SSK Labs — مختبر SSK

**AI-Orchestrated by Saleh Saaed Al-Katheri (صالح سعيد الكثيري)**

A unified, modular web utilities platform built on a reusable **Blueprint Mono** design system (**Arabic RTL / English LTR** + **Light / Dark** themes). Client-side suites (**IT & Developer Studio**, **PDF Suite**) execute **100% locally in the browser** (`0%` server load), while heavy media pipelines (**Media & Video Studio**) run through the unified **FastAPI + `yt-dlp` + Native `FFmpeg`** server on the same origin.

---

## Architecture & File Skeleton

```text
ssk-tools/
├── index.html                    # SSK Labs App Launchpad (Landing Page)
├── .env.example                  # Required environment configuration template
├── requirements.txt              # FastAPI, Uvicorn, yt-dlp, Pydantic Settings
├── Dockerfile                    # Single-container image (Python + FFmpeg + SSK Labs)
├── railway.json                  # 1-Click Railway Dockerfile + /api/health config
├── vercel.json                   # Vercel Edge CDN + Python Serverless (/api/oidc/*) config
├── api/
│   └── index.py                  # Vercel Python ASGI Serverless entrypoint
├── config/
│   ├── platform.json             # Brand identity, maker profile, social links & shell i18n
│   └── apps.json                 # Dynamic App Registry (drives Launchpad & Global Navbar)
├── assets/
│   ├── favicon.svg               # Blueprint Mono SSK vector icon
│   └── fonts/                    # Shared embedded Arabic TTF fonts (Tajawal & Almarai)
├── shared/
│   ├── styles/
│   │   ├── tokens.css            # Style 5: Blueprint Mono design tokens (Light & Dark)
│   │   └── blueprint.css         # Reusable UI components, layout shell, cards & controls
│   └── js/
│       ├── logger.js             # Frontend structured diagnostic logger
│       ├── platform.js           # Zero-fallback config loader, validator, i18n & shell renderer
│       └── launchpad.js          # Dynamic App Launchpad renderer
├── apps/
│   ├── it-studio/                # [100% Client-Side] APP-01: 14-Tool IT & Developer Studio (incl. QR Studio)
│   ├── pdf-suite/                # [100% Client-Side] APP-02: 25-Tool PDF Suite + WYSIWYG Editor
│   ├── media-studio/             # [Hybrid UI + Backend API] APP-03: Media & Video Studio
│   └── oidc-studio/              # [Public PKCE + RS256 IdP + Saudi ID] APP-04: OIDC & Identity Studio
└── server/
    ├── config.py                 # Strict .env validator (zero hardcoded fallbacks)
    ├── logger.py                 # Structured JSONL rotating file logger -> logs/ssk-labs.log
    ├── main.py                   # FastAPI server mounting /api/* + scoped static frontend
    ├── routers/
    │   ├── media.py              # /api/media/{acquire-url, upload, source, process, output}
    │   └── oidc.py               # /api/oidc/{discover, token, userinfo} CORS helper for external IdPs
    └── services/
        ├── ytdlp_service.py      # YouTube, X, Instagram, TikTok, Reddit & Vimeo acquisition
        ├── ffmpeg_service.py     # Native FFmpeg trim, crop, speed, audio fade/gain, MP4/MP3/GIF
        └── storage_service.py    # Scoped workspace job storage & automatic TTL cleanup
```

---

## Included Workspaces

### 1. IT & Developer Studio (`apps/it-studio/`) — *100% Client-Side (14 Utilities)*
1. **QR Code Studio (`#qr-studio`)**: 6 payload schemas (URL, Text, Wi-Fi, Email, Phone, vCard), 8 curated presets led by **SSK Blueprint**, custom dot/corner geometry, gradients, center logo/social icons, and `512px`–`2048px` PNG & vector SVG export.
2. **Hash Text (`#hash-text`)**: Live `MD5`, `SHA1`, `SHA256`, `SHA224`, `SHA512`, `SHA384`, `SHA3`, and `RIPEMD160` digests in Hex (lower/upper), Base64, Base64url, or Binary.
3. **UUIDs Generator (`#uuid-generator`)**: Bulk generation (`1`–`100`) across `NIL`, `v1`, `v3` (MD5 Namespace), `v4` (Random), `v5` (SHA-1 Namespace), and `v7` (Sortable Epoch) with formatting toggles.
4. **Encrypt / Decrypt Text (`#encryption`)**: Symmetric text encryption & decryption with `AES`, `TripleDES`, `Rabbit`, and `RC4`.
5. **HMAC Generator (`#hmac-generator`)**: Keyed-hash authentication codes across all 8 hash functions and 5 output encodings.
6. **Date-Time Converter (`#date-converter`)**: Instant conversion across `ISO 8601`, `ISO 9075`, `RFC 3339`, `RFC 7231`, Unix seconds, Milliseconds, `UTC`, `Mongo ObjectID`, Excel Serial, Islamic (Hijri), and Relative time.
7. **Base64 String & File Converter (`#base64-converter`)**: Unified UTF-8 String ↔ Base64/Base64url AND binary File ↔ Base64 / Data URI encoder & file downloader on one page.
8. **Text to Unicode (`#text-to-unicode`)**: Bidirectional converter for HTML decimal/hex entities, `\uXXXX` JS escapes, and `U+XXXX` code points.
9. **URL Encoder / Decoder (`#url-encoder`)**: Component & full-URI encoding/decoding plus an automatic URL & query parameter inspector.
10. **Escape HTML Entities (`#html-entities`)**: Escape & unescape named and numeric HTML entities (with optional non-ASCII escaping).
11. **Device Info & User-Agent Parser (`#device-info`)**: Live screen, viewport, DPR, color gamut/HDR, CPU cores, RAM, WebGL GPU vendor/renderer, battery, storage quota, network profile, and an editable User-Agent string parser on one page.
12. **JWT Parser & Verifier (`#jwt-parser`)**: Colorized token breakdown, decoded Header & RFC 7519 Payload claims with human-readable timestamps, live expiration status, and local WebCrypto `HS256`/`HS384`/`HS512` signature verification.
13. **String Diff Checker (`#diff-checker`)**: Split (side-by-side) and Unified diff views with line + inline word highlighting, word/character modes, and whitespace/case filters.
14. **JSON Prettify & Minify (`#json-studio`)**: Format (`2`/`4` spaces or Tab), minify to 1 line, recursively sort keys `A→Z`, and pinpoint exact syntax error line/column numbers.

### 2. PDF Suite (`apps/pdf-suite/`) — *100% Client-Side*
- **25 Specialized Utilities**: Merge, Split, Remove/Extract/Organize/Rotate Pages, Compress, Repair, PDF ↔ Word / Excel / Images / PowerPoint / Text, Page Numbers, Watermark, Crop, AES-256 Password Protection, Unlock, Redaction, Metadata Editor, and a full **Arabic BiDi WYSIWYG PDF & Signature Editor**.

### 3. Media & Video Studio (`apps/media-studio/` + `server/`) — *Powered by `yt-dlp` & Native `FFmpeg`*
- **Paste & Go Social Downloading**: Paste any **YouTube, X (Twitter), Instagram, TikTok, Reddit, or Vimeo** URL to either download immediately (`MP4` / `MP3 320k` / `Muted Video` up to `4K`) or load straight into the Studio Editor — or upload any local video/audio file.
- **Interactive Social Aspect-Ratio Cropper**: Draggable & corner-resizable visual crop frame with rule-of-thirds guides (`9:16` Shorts/Reels, `1:1` Square, `16:9` Widescreen, `4:5` Portrait, and `Freeform`).
- **Green Screen / Chroma Key Replacer**: Real-time `<canvas>` chroma preview, 1-click **Video Frame Eyedropper** color sampler, similarity & edge-feathering sliders, green spill suppression (`despill`), and replacement with either a solid color or a cover-fitted custom image/video background with optional bokeh blur.
- **Watermark Studio (Text or Image)**: Stamp Arabic/English text badges (native shaping in `Tajawal`, `Almarai`, or `JetBrains Mono` with optional pill badge) or custom `PNG`/`SVG`/`JPG` logos with opacity, scaling, 9-point quick-snap grid, and free drag-and-drop positioning over the video frame.
- **Precision Timeline Trimmer & Frame Snapshots**: Byte-range video scrubbing, loop-trim playback preview, playhead `[` / `]` markers, `±0.5s` nudge controls, and instant full-resolution `PNG` / `JPG` frame snapshots (including active Chroma Key & Watermark layers).
- **Fast Native `FFmpeg` Encoding**: Export to **MP4** (`H.264/AAC`, `Original`–`360p`, `CRF 18/23/28`), **MP3** (`128/192/320 kbps`), or palette-optimized **Animated GIF**, with playback speed (`0.5x`–`2.0x`), audio mute, volume gain (`25%`–`200%`), and audio fade-in / fade-out (`0s`–`5s`).

### 4. Public OIDC PKCE & Identity Studio (`apps/oidc-studio/` + `server/routers/oidc.py`)
- **5-Step Public PKCE Flow Runner (`No Client Secret`)**: Strictly focused on the **Public Client Authorization Code + `PKCE S256`** flow (`token_endpoint_auth_method: none`, zero `client_secret`) with an active endpoints strip and 5 explicit steps: **01. Generate PKCE & `/authorize` URL**, **02. Authenticate & Issue Single-Use `code`**, **03. `POST /token` Code Exchange & Claims Check**, **04. `GET /userinfo` Bearer Query**, and **05. `POST /token` Refresh Token Rotation & Replay Detection** — supporting both the built-in **RSA-2048 (`RS256`) Virtual IdP** and live external providers.
- **14 Public PKCE SDK Blueprints**: Filterable quick-start blueprints across **Mobile** (`Flutter`, `iOS Swift`, `Android Kotlin`, `React Native`), **Browser SPA** (`React / oidc-client-ts`, `Angular 17–19`, `Vanilla WebCrypto`), and **Server / CLI in Public PKCE Mode** (`Next.js`, `Node.js`, `Python FastAPI`, `Spring Boot 3`, `Java Nimbus`, `C# / .NET 8`, `Go`) — each with 4 explicit tabs (`1. Setup`, `2. Login & Exchange`, `3. /userinfo`, `4. Refresh Token`) and zero `client_secret`.
- **PKCE S256 Calculator, Discovery Inspector & Security Matrix**: Real-time RFC 7636 `ASCII → SHA-256 → Base64URL` verifier validator, `/.well-known/openid-configuration` + `JWKS` analyzer, and Public OAuth 2.1 token-storage matrix.
- **Saudi National ID & Iqama Validator (`Tab 4`)**: Real-time 10-digit Citizen (`1`) & Resident Iqama (`2`) validator (supporting Arabic-Indic `٠-٩` digits) with a 10-card modified-Luhn checksum visual breakdown, bulk batch validator with `CSV` export, valid test ID generator, and ready-to-copy implementations in **15 programming languages**.

---

## Running Locally

1. Copy `.env.example` to `.env` (already created locally) and install dependencies:
   ```powershell
   python -m pip install -r requirements.txt
   ```
   *(Requires `ffmpeg` and `ffprobe` on `PATH`.)*

2. Start the unified **SSK Labs** server:
   ```powershell
   python -m server.main
   ```
   Open `http://localhost:8000` (logs are written automatically to `logs/ssk-labs.log`).

---

## Cloud Deployment (Railway & Vercel)

### Option 1 — Full Platform on Railway *(1-Click · Recommended for All 4 Studios)*
1. Create a new project on **Railway** → **Deploy from GitHub repo** (`skathery1985/ssk-tools`).
2. Railway automatically detects `railway.json` and builds `Dockerfile` (Python 3.11 + native `FFmpeg` + `yt-dlp`), binds the dynamic `$PORT`, and verifies `/api/health`.
3. Generate a public domain in Railway — all 4 studios (including **Media Studio** `512 MB` uploads & `FFmpeg` encoding) run under one URL.

### Option 2 — Frontend on Vercel + Media Engine on Railway
1. **Deploy Backend on Railway**: Import `skathery1985/ssk-tools` on Railway and copy your generated Railway HTTPS URL (e.g. `https://ssk-tools-production.up.railway.app`).
2. **Point Frontend to Railway**: Set `"apiBaseUrl"` in `config/platform.json` to your Railway URL (`"https://ssk-tools-production.up.railway.app"`) and push. *(Optionally restrict `CORS_ALLOWED_ORIGINS` in Railway Variables to your Vercel domain.)*
3. **Deploy Frontend on Vercel**: Import `skathery1985/ssk-tools` on **Vercel** (`vercel.json` serves the global Edge CDN frontend + serverless `/api/oidc/*`, while **Media Studio** streams and uploads directly to Railway, bypassing Vercel's `4.5 MB` serverless payload limit).

### Docker Self-Hosting

```bash
docker build -t ssk-labs .
docker run -d --name ssk-labs --env-file .env -p 8000:8000 ssk-labs
```

---

## Adding Future Tools

- **Client-Only Tool**: Add `apps/<app-id>/index.html` using the shared Blueprint shell (`tokens.css`, `blueprint.css`, `platform.js`) and add one entry in `config/apps.json`.
- **Backend-Powered Tool**: Also add `server/routers/<app_id>.py` and register it with `app.include_router(...)` in `server/main.py`.
