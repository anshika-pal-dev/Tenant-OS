# Local Subdomain Development Guide

## Option 1: Using lvh.me or 1vh.me (No Local File Edits)
Wildcard local domains like lvh.me and 1vh.me resolve to 127.0.0.1 for any subdomain:
- http://company-a.lvh.me:5173
- http://company-b.lvh.me:5173
- http://company-a.1vh.me:5173

## Option 2: Using the Windows hosts File
1. Open Notepad as **Administrator**.
2. Open C:\Windows\System32\drivers\etc\hosts.
3. Add mappings for your local tenant subdomains:
   `	ext
   127.0.0.1 company-a.localhost
   127.0.0.1 company-b.localhost

@"
# Local Subdomain Development Guide

## Option 1: Using lvh.me or 1vh.me (No Local File Edits)
Wildcard local domains like lvh.me and 1vh.me resolve to 127.0.0.1 for any subdomain:
- http://company-a.lvh.me:5173
- http://company-b.lvh.me:5173
- http://company-a.1vh.me:5173

## Option 2: Using the Windows hosts File
1. Open Notepad as **Administrator**.
2. Open C:\Windows\System32\drivers\etc\hosts.
3. Add mappings for your local tenant subdomains:
   127.0.0.1 company-a.localhost
   127.0.0.1 company-b.localhost
4. Save the file and flush DNS if needed (ipconfig /flushdns).

## Testing Subdomains with Vite
Start the Vite dev server (
pm run dev inside rontend/) and open http://company-a.lvh.me:5173 or http://company-a.localhost:5173 in your browser.
