# RadFlow (`RadiologySuite`)

**RadFlow** is an iOS clinical & radiology voice dictation app built with SwiftUI, SwiftData, on-device MLX speech recognition (`MedASR`), Apple Speech fallback, and AI-powered report structuring. It lets doctors and radiologists dictate findings on-device, automatically segregate clinical facts into modular report templates, review/annotate studies, dispatch reports via WhatsApp/PDF/print, and stream live dictation over Wi-Fi straight to any desktop PACS/EMR cursor.

---

## Key Features

- **On-Device Clinical Speech Recognition**
  - **Primary (Physical Device):** On-device `MedASREngine` powered by **MLX Swift** (`ainergiz/medasr-mlx-fp16`, LASR Conformer-CTC) running locally on Apple Metal GPU with bundled weights (`RadiologySuite/Resources/MedASR-MLX/`).
  - **Fallback:** `AppleStreamingEngine` (`SFSpeechRecognizer`) with RadLex radiology vocabulary hints.
  - **Audio Capture:** 16 kHz resampling pipeline (`AudioCapture.swift`) with interruption handling and live audio waveform levels.
- **AI Report Auto-Fill & Structuring**
  - Converts unstructured dictation or pasted notes into structured template sections via the Supabase Edge Function (`supabase/functions/ai-proxy`) backed by OpenRouter (`~deepseek/deepseek-flash-latest` with automatic `404` model failover).
  - Handles bilingual/custom templates (including tolerant parenthetical heading matching) and optional live rolling dictation correction (`LiveAICorrector` via Apple Foundation Models / LLM).
- **Modular Templates & Presets**
  - Built-in templates (`TemplatePresets.swift`): *Medical Chart (Outpatient)*, *Clinic Parcha (Prescription Pad)*, *OPD Quick Slip*, *RSNA Structured Radiology*, *Patient Care & Action Plan* (bilingual English/Hindi), *Ultrasound Organ Matrix*, and *Emergency STAT Note*, plus custom template builder, voice macros, and PencilKit canvas blocks.
- **Patient Records, Imaging & Sharing**
  - Local **SwiftData** persistence (`Patient`, `RadiologyReport`, `ReportTemplate`, `DictationSession`, `ImageItem`, `ClinicProfile`) with custom clinic branding/letterhead, PDF export/printing (`ReportRenderer`), HL7 export (`HL7Exporter`), DICOM/X-ray image attachment & annotation, and one-tap **WhatsApp** dispatch.
- **Wireless Remote Dictation (Desktop Bridge)**
  - Pairs automatically over local Wi-Fi via Bonjour/Zeroconf (`_ledis._tcp`, TCP port `48484`) with the cross-platform Python companion (`scripts/radflow_desktop_bridge.py`) to type dictated text directly into desktop EMR, PACS, Word, or browser fields.
- **Auth**
  - Sign in with Apple backed by Supabase Auth (`AuthService.swift`, tokens stored in Keychain), with a Simulator-only onboarding skip for local testing.

---

## Repository Structure

```text
.
├── RadiologySuite/
│   ├── App/                   # RadiologyApp entry point, Dock navigation, seeders
│   ├── Core/                  # AudioCapture, MedASREngine (+ MLXMedASR), SpeechEngine,
│   │                          # LLMService, LiveAICorrector, AuthService, SupabaseConfig
│   ├── Features/
│   │   ├── Dictation/         # DictationViewModel, RecordSheet, QuickDictationOverlay
│   │   ├── Report/            # ReportBuilderView, ReportsBoard, ReportRenderer, Settings, Legal
│   │   ├── Templates/         # ModularTemplateBuilderView, TemplatePickerButton, PencilKit
│   │   ├── Patients/          # PatientListView, PatientDetailView
│   │   ├── Imaging/           # XrayAttachView, FullScreenImageView
│   │   ├── ImageAnnotation/   # DICOMAnnotationView
│   │   ├── Dispatch/          # WhatsAppDispatchService
│   │   ├── WirelessRemote/    # LiveRemoteDictation, RemoteConnectionService
│   │   ├── MedicalCoding/     # ICD-10 / CPT coding helpers
│   │   ├── Multilingual/      # Patient voice explainer service
│   │   └── Onboarding/        # WelcomeView, OnboardingView, SplashView
│   ├── Models/                # Store.swift (SwiftData @Models), TemplatePresets, ImagingModality
│   └── Resources/             # MedASR-MLX weights/config, RadLex & vocab JSONs
├── supabase/functions/
│   └── ai-proxy/              # OpenRouter chat/completion proxy Edge Function
├── scripts/
│   ├── radflow_desktop_bridge.py   # Desktop Bonjour/TCP receiver for Wireless Remote
│   ├── build_mac_app.sh            # Packages Radflow Desktop.app with PyInstaller
│   ├── install_ledis_desktop.*     # Desktop bridge installers (macOS/Windows)
│   ├── mine_reports.py             # Radiology n-gram / phrase mining pipeline
│   ├── download_mimic.sh           # PhysioNet MIMIC dataset fetcher
│   └── download_medasr_mlx.sh      # Hugging Face MedASR MLX weights fetcher
├── docs/                      # Privacy policy & terms HTML pages
├── RadiologySuite.xcodeproj/  # Xcode project (iOS 17.0+, Swift 5.10)
└── project.yml                # XcodeGen project spec
```

---

## Getting Started (iOS App)

### Prerequisites
- macOS with **Xcode 16+** and **iOS 17.0+** target/simulator
- Xcode **Metal Toolchain** (required to compile `mlx-swift` Metal shaders):
  ```bash
  xcodebuild -downloadComponent MetalToolchain
  ```
- Optional: [XcodeGen](https://github.com/yonaskolb/XcodeGen) if regenerating `RadiologySuite.xcodeproj` from `project.yml`.

### Run in Xcode
1. Open `RadiologySuite.xcodeproj` in Xcode.
2. Let Swift Package Manager resolve `mlx-swift` (`0.21.0+`).
3. Select the **`RadiologySuite`** scheme and choose a physical iPhone (recommended for full `MedASR` Metal GPU dictation and Sign in with Apple) or an iOS Simulator.
4. Build and run (`Cmd + R`).
   - *Simulator notes:* `MedASREngine` Metal inference and Apple Sign-In hardware attestation (`akd`) are bypassed/optional on Simulator (`Continue in Simulator (Skip Apple ID)` on onboarding); you can also paste or type text directly in `RecordSheet` to test AI template segregation.

---

## Backend Setup (Supabase `ai-proxy`)

Report structuring routes through `supabase/functions/ai-proxy/index.ts` so the OpenRouter API key never ships in the iOS binary.

1. Set your OpenRouter secret in Supabase (`htqheofokgmpggzfwgbq` or your project ref in `RadiologySuite/Core/SupabaseConfig.swift`):
   ```bash
   supabase secrets set OPENROUTER_API_KEY="sk-or-v1-..." --project-ref <PROJECT_REF>
   ```
2. Deploy the Edge Function:
   ```bash
   supabase functions deploy ai-proxy --project-ref <PROJECT_REF>
   ```

---

## Wireless Remote Desktop Companion

To dictate from your iPhone directly into any cursor on your Mac, Windows PC, or Linux desktop:

```bash
pip install zeroconf pyautogui pyperclip
python3 scripts/radflow_desktop_bridge.py
```

Or build a standalone macOS `.app` bundle:
```bash
bash scripts/build_mac_app.sh
```
- **macOS:** Grant Accessibility access (`System Settings → Privacy & Security → Accessibility`) to Terminal or `Radflow Desktop.app` so it can paste/type at the active cursor.
- **Discovery:** Advertises `_ledis._tcp.local.` on TCP port `48484` on your local Wi-Fi; open the **Remote** tab in RadFlow on iOS to pair automatically.

---

## Medical ASR Corpus & Training Pipeline

The repository also includes the offline phrase-mining pipeline (`scripts/mine_reports.py`) for building domain radiology phrase corpora for Apple `SFCustomLanguageModelData` and vocabulary lists.

### Getting MIMIC Access (One-Time, ~2–5 Days)
1. Complete CITI Human Subjects training (`"Data or Specimens Only Research"`, free): https://www.citiprogram.org
2. Create a PhysioNet account and submit credentialing with your CITI certificate: https://physionet.org
3. Sign the Data Use Agreements (DUA) for:
   - MIMIC-CXR v2.0.0: https://physionet.org/content/mimic-cxr/
   - MIMIC-IV-Note v2.2: https://physionet.org/content/mimic-iv-note/
4. Download raw data (stored locally under `data/raw/`, git-ignored):
   ```bash
   bash scripts/download_mimic.sh
   ```

### Pipeline
```text
data/raw/                 ← raw downloads (never committed)
scripts/mine_reports.py   ← MIMIC text → cleaned sections → n-gram frequencies
output/phrases_*.json     ← weighted phrases per modality
output/Phrases.swift      ← generated Swift source for SFCustomLanguageModelData
```

### Public Alternatives (No Credentialing Required)
- **RadLex** term list (free registration): https://www.rsna.org/radlex
- **IU Open-i** chest reports (~4k public reports)
- **PubMed Central** Open Access radiology subset

### Data Handling Rules
- **Never commit or redistribute raw MIMIC text** anywhere — only derived frequency counts / vocabulary lists (`output/`, `RadiologySuite/Resources/*.json`) may be shipped.
- Version phrase files (`v1`, `v2`…) cleanly when regenerating custom language models.

---

## License

See [LICENSE](LICENSE).
