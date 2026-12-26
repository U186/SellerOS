# SellerOS · AI Catalogue Studio

[Open SellerOS online](https://selleros-catalogue-u186.avidknot9.chatgpt.site) · [Download the Windows project](https://github.com/U186/SellerOS/archive/refs/heads/main.zip)

Sign in with the owner ChatGPT account to use the cloud edition. No installation or local server is required. The hosted database and photos are separate from Windows data. This repository contains the optional local edition. The hosted Worker runs in a private Sites project. Keep the online tab open for queued tasks. Configure provider keys in Settings. Use https://selleros-catalogue-u186.avidknot9.chatgpt.site/dropbox-return for the cloud Dropbox redirect URI.

## Optional local edition

1. Extract the entire ZIP. Double-click **Start SellerOS.cmd**. Leave its window running. It opens the local dashboard automatically. On a PC with Anaconda and the packages below, no further setup is needed.
2. Use the automatically opened local tab for the Windows edition.
3. Create a brand and a listing. Upload JPG, PNG or WebP photos in batches under 32 MB. Review observations and complete the required facts. Save and check requirements, then generate or enter the copy manually. Refresh after tasks finish in Activity history. Approve the listing and review images separately.
4. In Excel Export Centre select records and preview them. Click Generate Excel to create the file. Default workbooks and CSVs can include unfinished drafts. The category template mode requires readiness checks.

For a fresh PC with Python 3.11+ run these commands from the extracted folder in PowerShell.

    python -m venv .venv
    .\.venv\Scripts\python.exe -m pip install -r requirements.txt
    .\.venv\Scripts\python.exe server.py

Run the tests with the same interpreter and test_studio.py. They use temporary data and mock AI, without paid calls.

## Optional services

In Settings, set each HTTPS provider base including /v1, model name and associated API key. Text and vision require OpenAI-compatible chat completions with JSON object mode. Image edits require multipart images/edits with a base64 response. Check available models, sizes and prices in your account. Start with one photo. Defaults use 1024x1024. Configure 2000x2000 only if supported. An image job sends the reference to the image provider and both images to vision. Reference analysis starts automatically when vision is configured. Generation sends product details and research to the selected services. Set estimated rupee rates per call and a monthly request cap before bulk jobs. Zero means no cap. Configured means credentials are stored, not verified.

For Dropbox use an App Folder app with files.content.write, files.metadata.read, sharing.write and sharing.read permissions. Register http://127.0.0.1:5179/callback as redirect URI. Save app key and secret, then Connect Dropbox and approve OAuth. Refresh after returning. Enabling automatic uploads shares approved photos via Dropbox links. Uploading a replacement for the same SKU and slot replaces its remote file. Only Approved is shared. Original and Generated folders are reserved, with reference JPEGs and generated revisions retained locally. Direct image links are checked during upload and marketplace template export. Check actual Amazon ingestion separately.

Optional environment overrides include SELLEROS_HOME for data, SELLEROS_TEXT, SELLEROS_VISION, SELLEROS_IMAGE, SELLEROS_APP and SELLEROS_SECRET for keys. TEXT_BASE, VISION_BASE, IMAGE_BASE and corresponding _MODEL values initialize defaults on first run. Never commit private files or keys.

## Storage and recovery

This is a single-user loopback server with a SQLite database and disk photo storage. GitHub Pages hosts only public assets. Your Windows account and the current server pairing code control access. Protect the PC and trust only your own local app or the specified Pages site. Never expose port 5179 to the internet.

The default data directory is Documents\SellerOS-Data under your user profile. Settings downloads a ZIP containing the database and photos. Keep vault.key separately in a secure place. It decrypts the saved service credentials. Back up the entire directory while the server is stopped to include uploaded templates. To recover, stop the server, retain the existing directory under a different name, extract the ZIP into a fresh data directory, add the matching vault.key and restart. Check records before discarding the previous copy.

## Scope

- Local single-user edition. No hosted database, team accounts, unattended cloud worker, or multi-device sync. Large catalogues have not been load-tested. Keep one editing tab open. Reload after changes from a worker. Cancellation cannot retract an external call.
- Research uses estimates and pasted report data. No live Amazon feed or automatic Amazon submission. Review category limits, originality, advertising claims and every image with a human. General rules are partial and can be extended in Settings.
- XLSX mapping supports ordinary workbooks via openpyxl. Mark mandatory fields manually. Complex validation extensions, macros, external links and specialized Amazon templates may not round-trip. Keep originals and validate with Seller Central before use.
- GitHub Pages deployment uses main and the repository root. The public version includes a generic writing instruction. Set your own instructions in Master prompt, or place a private prompt.txt next to server.py before first launch. Never upload private prompts. Runtime records and edited prompt versions stay on your machine.


