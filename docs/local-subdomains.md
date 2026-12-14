# Local Subdomain Development Guide

## Option 1: Using `lvh.me` or `1vh.me` (No Hosts File Edits)
Wildcard local domains like `lvh.me` and `1vh.me` resolve to `127.0.0.1` for any subdomain:
- `http://company-a.lvh.me:5173`
- `http://company-b.lvh.me:5173`
- `http://company-a.1vh.me:5173`

## Option 2: Using the Hosts File
On Windows (`C:\Windows\System32\drivers\etc\hosts`, open Notepad as **Administrator**), or `/etc/hosts` on macOS/Linux:

```text
127.0.0.1 company-a.localhost
127.0.0.1 company-b.localhost
```

Save the file and flush DNS on Windows if needed (`ipconfig /flushdns`).

## Testing Subdomains with Vite + Express Proxy
1. Start the backend server (`npm run dev` inside `backend/`) on port `5000`.
2. Start the Vite dev server (`npm run dev` inside `frontend/`) on port `5173`.
3. Open `http://company-a.lvh.me:5173` or `http://company-a.localhost:5173`.
   Vite proxies `/api/*` requests to `http://127.0.0.1:5000` with `changeOrigin: false`, preserving the `Host` header for backend tenant resolution.
