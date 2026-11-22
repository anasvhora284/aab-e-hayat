#!/data/data/com.termux/files/usr/bin/bash
cd "$(dirname "$0")"
echo "Starting Aab-e-Hayat reading site at http://localhost:8000"
python3 -m http.server 8000
