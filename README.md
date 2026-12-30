# Gopeed TeraBox Share Resolver (prototype)

A prototype Gopeed extension for public TeraBox share URLs.

## Current scope

- Recognizes common TeraBox `/s/1...` share URL domains, including `1024terabox.com`.
- Attempts to read the public share page, extract `jsToken`, list shared files, and pass returned direct links to Gopeed.
- Recursively enumerates subfolders and follows the endpoint's `has_more` pagination flag.

## Important limitations

- This is an **experimental prototype**, not a verified release. It has passed JavaScript syntax and manifest JSON checks, but has not yet been tested against a live TeraBox share from this environment.
- TeraBox can change its page/API at any time. Some shares may require an extraction code, login, CAPTCHA, or other verification; this prototype does not yet implement password verification.
- It does not bypass VIP limits, CAPTCHA, or access controls. A direct link may still be throttled or rejected by TeraBox.
- Folder recursion and pagination depend on TeraBox's current legacy public-share API behavior.

## Local installation for testing (Windows desktop)

1. Extract the ZIP to a permanent folder.
2. Open Gopeed → Extensions.
3. Enable developer mode by clicking the install button five times in a row (desktop only).
4. Choose the extracted `gopeed-extension-terabox` folder as the local extension directory.
5. Create a task using a public TeraBox share URL.

## URL installation

Gopeed installs extensions from a Git repository URL. To publish this project for URL installation, the folder must first be pushed to a Git hosting repository and the `repository.url` field in `manifest.json` must be changed to that repository URL.
