#!/bin/bash
# Fail instead of encoding an empty dist.html.
set -e

npx --yes --package inline-source-cli@2.0.0 inline-source --attribute "" --compress false --root ./build ./build/index.html > dist.html
openssl base64 -in dist.html -out dist.html.b64
