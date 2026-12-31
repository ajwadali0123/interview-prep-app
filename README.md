# InterviewPrep Studio

A cross-platform (Linux & Windows) dark-themed interview preparation desktop and web application. Record interview questions (audio + optional video), organize each question in its own tab with editable titles, record practice responses using your default or selected microphone and camera, and review, star, or bulk-delete responses in a built-in media player.

---

## Installation (Desktop App)

Download the latest release from the [GitHub Releases](https://github.com/ajwadali0123/interview-prep-app/releases) page:

### Windows (Recommended: Installer)
1. Download **`InterviewPrep Studio Setup <version>.exe`** (fastest startup—extracts files once).
   - *Alternative:* Download **`InterviewPrep Studio <version>.exe`** if you prefer a single-file portable executable that requires no installation (note: portable builds decompress to `%TEMP%` on every launch, so startup is slower).
2. Double-click the downloaded `.exe`.
   - If **Windows SmartScreen** appears ("Windows protected your PC") because the app is unsigned, click **More info** -> **Run anyway**.
3. Once installed, launch **InterviewPrep Studio** from your Start Menu or Desktop shortcut.
4. *(Optional)* Open **Settings** (gear icon) -> **Recordings Directory** -> **Choose Folder** to store your recordings in a local folder instead of app storage.

### Linux
1. Download **`InterviewPrep Studio-<version>.AppImage`**.
2. Make it executable and run it:
   ```bash
   chmod +x InterviewPrep\ Studio-*.AppImage
   ./InterviewPrep\ Studio-*.AppImage
   ```

### macOS
1. If a macOS release is attached (`.dmg` or `.zip`), open the `.dmg` and drag **InterviewPrep Studio** into **Applications** (or unzip the `.zip`).
2. On first launch, if macOS Gatekeeper blocks the unsigned app, right-click **InterviewPrep Studio** -> **Open** -> **Open**.

---

## System Architecture

```mermaid
flowchart TB
    subgraph Shell["Cross-Platform Runtime (Linux & Windows)"]
        Electron["Electron Main Process\n(electron/main.cjs)\nMedia Permission Handler"]
        Browser["Modern Browser / Vite Dev\n(Web Mode)"]
    end

    subgraph UI["React + Radix UI + Tailwind Dark Theme"]
        Header["Header\n(Add Question / Settings)"]
        Tabs["QuestionTabs\n(@radix-ui/react-tabs)"]
        Panel["QuestionPanel\n(Title Editor + Question Player)"]
        List["ResponseList\n(Date-Sorted, Star, Select Unstarred, Delete)"]
        Player["MediaPlayer\n(media-chrome Audio/Video Player)"]
        RecModal["RecordModal\n(Live Preview + MediaRecorder)"]
        SetModal["SettingsModal\n(Mic & Camera Selector)"]
    end

    subgraph Media["Web Media APIs"]
        Devices["useMediaDevices\n(enumerateDevices)"]
        Recorder["useMediaRecorder\n(getUserMedia + MediaRecorder)"]
    end

    subgraph StateStorage["State & Local Persistence"]
        Zustand["useAppStore (Zustand + persist)\nDevice IDs, Active Tab, Checked IDs"]
        Dexie["InterviewPrepDatabase (Dexie / IndexedDB)\nquestions & responses + Media Blobs"]
    end

    Electron --> UI
    Browser --> UI
    Header --> RecModal
    Header --> SetModal
    Tabs --> Panel
    Panel --> List
    Panel --> Player
    List --> Player
    SetModal --> Devices
    RecModal --> Recorder
    Devices --> Zustand
    Recorder --> Dexie
    Dexie -->|useLiveQuery| UI
    Zustand --> UI
```

---

## Features & Libraries Used

| Concern | Library | Purpose |
| --- | --- | --- |
| UI Framework | **React 18 + TypeScript + Vite** | Fast, strictly typed component architecture |
| Styling | **Tailwind CSS v4** | Modern dark-first UI (`zinc-950` palette, `indigo` accents) |
| Accessible Primitives | **Radix UI** (`tabs`, `dialog`, `select`, `switch`, `checkbox`, `scroll-area`) | Accessible tabs, modals, dropdowns, toggles, and custom scrollbars |
| Media Playback | **Media Chrome** (`media-chrome`) | Professional `<media-controller>` player for both video+audio and audio-only recordings |
| Local Database | **Dexie.js** (`dexie`, `dexie-react-hooks`) | IndexedDB persistence storing question/response metadata and binary `Blob` recordings |
| App State | **Zustand** (`zustand`) | Persistent device preferences (`audioInputId`, `videoInputId`) and selection state |
| Icons | **Lucide React** (`lucide-react`) | Crisp vector icons |
| Desktop Packaging | **Electron + electron-builder** | Cross-platform desktop runtime and installers for Linux (`AppImage`, `deb`) and Windows (`nsis`) |
| Testing | **Vitest + React Testing Library + fake-indexeddb** | Unit & component tests for DB, store, and response list actions |

---

## Guide for Future Agentic Development

### Directory Map

- `electron/main.cjs` — Electron main process; configures `setPermissionRequestHandler` and `setPermissionCheckHandler` for `'media'` so microphone/camera access works out of the box on Linux and Windows.
- `electron/preload.cjs` — Minimal `contextBridge` exposing `window.electronEnv.platform`.
- `src/types/index.ts` — Core domain types (`Question`, `InterviewResponse`, `MediaDeviceOption`).
- `src/db/database.ts` — `InterviewPrepDatabase` (Dexie). Two tables:
  - `questions`: indexed by `id, createdAt`
  - `responses`: indexed by `id, questionId, createdAt, starred`
  - Deleting a question runs a read-write transaction that cascades to all responses with matching `questionId`.
- `src/store/useAppStore.ts` — Zustand store persisted to `localStorage` under `'interview-prep-settings'`. Holds `audioInputId`, `videoInputId` (default `'default'`), `activeQuestionId`, `selectedResponseId`, and `checkedResponseIds`. Includes `selectAllUnstarred(responses)`.
- `src/hooks/useMediaDevices.ts` — Wraps `navigator.mediaDevices.enumerateDevices()` and listens to `devicechange`. Can optionally request temporary `getUserMedia` permission so device labels populate.
- `src/hooks/useMediaRecorder.ts` — Wraps `getUserMedia` (with graceful fallback to audio-only if a requested camera is unavailable) and `MediaRecorder` using the best supported MIME type (`getSupportedMimeType` in `src/lib/utils.ts`).
- `src/components/MediaPlayer.tsx` — Creates and revokes `URL.createObjectURL(blob)` safely via `useEffect`, rendering `<media-controller>` for video or `<media-controller audio>` for audio-only recordings.
- `src/components/RecordModal.tsx` — Handles both `'question'` (editable title + audio + optional video switch) and `'response'` (defaults to configured mic + camera).
- `src/components/ResponseList.tsx` — Scrollable, date-sorted (newest first) list of responses with Star toggle, individual checkboxes, **Select Unstarred**, and **Delete** actions.

### Extension Points

- **Transcription / AI Feedback**: Extend `InterviewResponse` in `src/types/index.ts` and bump `this.version(2)` in `src/db/database.ts` to store transcripts or scores alongside `mediaBlob`.
- **Export / Backup**: Add a JSON/ZIP exporter reading `db.questions.toArray()` and `db.responses.toArray()`.
- **Cloud Sync**: Replace or sync `src/db/database.ts` helpers while keeping the `useLiveQuery` reactive UI contract intact.

---

## Running & Building

### Prerequisites
- **Node.js 20+** and **npm**

### Web Mode (Linux / Windows)
```bash
npm install
npm run dev
```

### Desktop Mode (Electron on Linux / Windows)
```bash
# Development (Vite + Electron)
npm run electron:dev

# Production preview in Electron
npm run electron:start
```

### Build Distributables
```bash
# Linux (.AppImage, .deb)
npm run dist:linux

# Windows (.exe NSIS installer)
npm run dist:win
```

### Run Tests & Typecheck
```bash
npm test
npm run build
```
