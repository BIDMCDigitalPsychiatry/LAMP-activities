#!/bin/bash
# Stop on the first error. Otherwise a failed inline step leaves an empty
# dist.html that still gets base64-encoded and deployed.
set -e

# Pinned so CI never runs a newly published version unreviewed.
npx --yes --package inline-source-cli@2.0.0 inline-source --attribute "" --compress false --root ./build ./build/index.html > dist.html
openssl base64 -in dist.html -out dist.html.b64
