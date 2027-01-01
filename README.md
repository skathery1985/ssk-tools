# SSK Labs — مختبر SSK

**AI-Orchestrated by Saleh Saeed Al-Katheri (صالح سعيد الكثيري)**

A unified, modular web utilities platform built on a reusable **Blueprint Mono** design system (**Arabic RTL / English LTR** + **Light / Dark** themes) and deployed 100% on **Vercel** (`$0` external backend required). Client-side suites (**IT & Developer Studio**, **PDF Suite**, and **Media Studio's `ffmpeg.wasm` video/audio editor**) execute **100% locally inside the browser**, paired with stateless FastAPI serverless helpers for **OIDC PKCE** and **Social URL streaming**.

---

## Architecture & File Skeleton

```text
ssk-tools/
├── index.html                    # SSK Labs App Launchpad (Landing Page)
├── .env.example                  # Required environment configuration template
├── requirements.txt              # FastAPI, Uvicorn, yt-dlp, Pydantic Settings
├── Dockerfile                    # Single-container image (Python + FFmpeg + SSK Labs)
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

### 1. IT & Developer Studio (`apps/it-studio/`) — *100% Client-Side (16 Utilities)*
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
11. **Device Info & User-Agent Parser (`#device-info`)**: Live public IP address (IPv4/IPv6 + Copy), screen, viewport, DPR, color gamut/HDR, CPU cores, RAM, WebGL GPU vendor/renderer, battery, storage quota, network profile, and an editable User-Agent string parser on one page.
12. **JWT Parser & Verifier (`#jwt-parser`)**: Colorized token breakdown, decoded Header & RFC 7519 Payload claims with human-readable timestamps, live expiration status, and local WebCrypto `HS256`/`HS384`/`HS512` signature verification.
13. **String Diff Checker (`#diff-checker`)**: Split (side-by-side) and Unified diff views with line + inline word highlighting, word/character modes, and whitespace/case filters.
14. **JSON Prettify & Minify (`#json-studio`)**: Format (`2`/`4` spaces or Tab), minify to 1 line, recursively sort keys `A→Z`, and pinpoint exact syntax error line/column numbers.
15. **Password Generator (`#password-generator`)**: Unbiased Web Crypto (`crypto.getRandomValues`) password generator with length (`4`–`128`), quick length presets (`12`/`16`/`24`/`32`), character-set toggles, ambiguous-character exclusion, bulk mode (`1`–`50`), and live strength & Shannon entropy meter.
16. **XML Formatter & Minifier (`#xml-studio`)**: Prettify (`2`/`4` spaces or Tab), minify, validate XML syntax via native `DOMParser`, self-close empty tags, strip comments, and download `.xml`.
17. **Regex Tester & Presets (`#regex-tester`)**: 100% client-side live regular expression tester with 10 curated presets (`Saudi Mobile`, `Saudi ID / Iqama`, `Saudi IBAN`, `Email`, `URL`, `IPv4`, `UUID`, `Date`, `Arabic Words`, `Strong Password`), flag chips (`g`/`i`/`m`/`s`/`u`), live highlighted preview, capture groups (`$1` & named groups), collapsible Find & Replace, and quick reference cheat sheet.

### 2. PDF Suite (`apps/pdf-suite/`) — *100% Client-Side*
- **25 Specialized Utilities**: Merge, Split, Remove/Extract/Organize/Rotate Pages, Compress, Repair, PDF ↔ Word / Excel / Images / PowerPoint / Text, Page Numbers, Watermark, Crop, AES-256 Password Protection, Unlock, Redaction, Metadata Editor, and a full **Arabic BiDi WYSIWYG PDF & Signature Editor**.

### 3. Media & Video Studio (`apps/media-studio/`) — *In-Browser `ffmpeg.wasm` + Stateless Social Streaming*
- **Paste & Go Social Streaming + Local Files**: Stream social links (**X / Twitter, Instagram, TikTok, Reddit, Vimeo, YouTube**) or drop any local video/audio file (`MP4`, `MOV`, `WEBM`, `MKV`, `MP3`, `WAV`, `M4A`) directly into browser memory (`0` file upload to external servers).
- **Interactive Social Aspect-Ratio Cropper**: Draggable & corner-resizable visual crop frame with rule-of-thirds guides (`9:16` Shorts/Reels, `1:1` Square, `16:9` Widescreen, `4:5` Portrait, and `Freeform`).
- **Green Screen / Chroma Key Replacer**: Real-time `<canvas>` chroma preview, 1-click **Video Frame Eyedropper** color sampler, similarity & edge-feathering sliders, green spill suppression (`despill`), and replacement with either a solid color or a cover-fitted custom image/video background with optional bokeh blur.
- **Watermark Studio (Text or Image)**: Stamp Arabic/English text badges (native shaping in `Tajawal`, `Almarai`, or `JetBrains Mono` with optional pill badge) or custom `PNG`/`SVG`/`JPG` logos with opacity, scaling, 9-point quick-snap grid, and free drag-and-drop positioning over the video frame.
- **Precision Timeline Trimmer & Frame Snapshots**: Instant local video scrubbing, loop-trim playback preview, playhead `[` / `]` markers, `±0.5s` nudge controls, and full-resolution `PNG` / `JPG` frame snapshots (including active Chroma Key & Watermark layers).
- **Dedicated Audio Editor (`MOD-03`)**: Upload or record directly from your microphone, interactive WebAudio `<canvas>` waveform with draggable Start `[` / End `]` trim handles, **slowing & speeding from `0.25x` up to `4.0x`** (`0.25x`–`4x` presets + `0.05x` fine slider), **Sound Thickness** (`-10` Thinner ↔ `+10` Thicker), **Voice Pitch** (`-12` to `+12` semitones via real-time WSOLA), **live Reverse Audio** (`areverse`), tone presets (`Voice Clarity`, `Bass Boost`, `Podcast`, `Lo-Fi`), loudness normalization (`dynaudnorm`), volume boost (`25%`–`300%`), fade-in/out (`0s`–`10s`), and export to **MP3**, **WAV (Lossless)**, **M4A (AAC)**, or **FLAC (Lossless)**.
- **Image Editor (`MOD-03`)**: 100% client-side image converter (**PNG**, **JPG**, **WebP**, **BMP**, **SVG**, **ICO**) with quality slider, interactive aspect-ratio crop & resize (`1:1`, `16:9`, `9:16`, `4:5`, `4:3`, `Free`), rotate/flip, **Smart Flood-Fill & Global Background Remover** (with transparent or solid color replacement), and a pixel **Color Picker** (`HEX`, `RGB`, `HSL` + recent palette).
- **100% Client-Side `ffmpeg.wasm` Web Worker Encoding**: Export directly in the browser to **MP4** (`H.264/AAC`, `Original`–`360p`, `CRF 18/23/28`), **MP3 / WAV / M4A / FLAC**, or palette-optimized **Animated GIF**.

### 4. IAM Studio (`apps/oidc-studio/` + `server/routers/oidc.py`)
- **OAuth 2.0 & OIDC Flows (`MOD-01`)**: Built-in RS256 Virtual IdP sandbox with focused step-by-step wizards for all 6 grant types (**Code Flow with PKCE Public**, **Code Flow Confidential**, **Client Credentials M2M**, **Device Authorization RFC 8628**, **Implicit Legacy**, **Hybrid OIDC**), documented **Postman Collection v2.1** downloads, Discovery/JWKS inspector, expandable **Local Token Validation Checklist**, and **OIDC Security Checklist**.
- **OAuth 2.0 & OIDC Flows Playground (`MOD-02`)**: Live external IdP playground (`Auth0`, `Keycloak`, `Entra ID`, `Okta`, etc.) with `Auto-Discover` and interactive testing across all 6 flows + Postman export.
- **14 Public PKCE SDK Blueprints (`MOD-03`)**: Filterable card directory across **Mobile** (`Flutter`, `iOS Swift`, `Android Kotlin`, `React Native`), **Browser SPA** (`React / oidc-client-ts`, `Angular 17–19`, `Vanilla WebCrypto`), and **Server / CLI in Public PKCE Mode** (`Next.js`, `Node.js`, `Python FastAPI`, `Spring Boot 3`, `Java Nimbus`, `C# / .NET 8`, `Go`) — each with 4 explicit tabs (`1. Setup`, `2. Login & Exchange`, `3. /userinfo`, `4. Refresh Token`) and zero `client_secret`.
- **Saudi National ID & Iqama Validator (`MOD-01`)**: Single unified workspace handling 10-digit single IDs (with collapsible modified-Luhn visual breakdown) AND bulk pasted lists (with CSV export), inline valid test ID generator (`1–50`), and a collapsed **15-language `validateSAID`** code drawer.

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

## Vercel & Docker Deployment

- **Vercel (100% Free — Zero External Backend Needed)**: Push to `main` and deploy directly on Vercel (`vercel.json` + `api/index.py`). All 4 studios run directly on Vercel.
- **Local Docker**:
  ```bash
  docker build -t ssk-labs .
  docker run -d --name ssk-labs -p 8000:8000 ssk-labs
  ```

---

## Adding Future Tools

- **Client-Only Tool**: Add `apps/<app-id>/index.html` using the shared Blueprint shell (`tokens.css`, `blueprint.css`, `platform.js`) and add one entry in `config/apps.json`.
- **Backend-Powered Tool**: Also add `server/routers/<app_id>.py` and register it with `app.include_router(...)` in `server/main.py`.
