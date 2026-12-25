#!/usr/bin/env bash
set -euo pipefail

VERSION="${OPENVSP_VERSION:-3.57.1}"
OS="$(uname -s)"
ARCH="$(uname -m)"

echo "=== OpenVSP ${VERSION} Local Setup Helper (${OS} / ${ARCH}) ==="

if command -v vspscript >/dev/null 2>&1; then
  echo "Already installed: $(command -v vspscript)"
  exit 0
fi

if [[ "$OS" == "Darwin" ]]; then
  cat <<MSG
macOS detected:
  1. Download OpenVSP ${VERSION} for macOS from https://openvsp.org/download.php
  2. Unzip / move OpenVSP to /Applications/OpenVSP
  3. Add to PATH in ~/.zshrc:
       export PATH="/Applications/OpenVSP:\$PATH"
  4. Re-run: make run-vsp
MSG
elif [[ "$OS" == "Linux" ]]; then
  cat <<MSG
Linux detected (Ubuntu 22.04/24.04 x86_64):
  1. Download the Ubuntu zip from https://openvsp.org/zips/current/linux/
     (look for OpenVSP-${VERSION}-Ubuntu-*.zip)
  2. Unzip to /opt/openvsp and add to PATH:
       sudo mkdir -p /opt/openvsp && sudo unzip OpenVSP-${VERSION}-Ubuntu-*.zip -d /opt/openvsp
       export PATH="\$(dirname \$(find /opt/openvsp -name vspscript -type f | head -n1)):\$PATH"
  3. For headless servers, use Docker:
       docker build --build-arg OPENVSP_URL="<ubuntu-zip-url>" -t dwu-openvsp .
       docker run --rm -v "\$PWD:/workspace" dwu-openvsp make run-vsp
MSG
else
  echo "Windows/other OS detected. Download OpenVSP ${VERSION} from https://openvsp.org/download.php or use Docker."
fi
