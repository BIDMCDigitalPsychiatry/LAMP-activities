#!/bin/bash

# Optionally specify which directories only to build.
ALL_ARGS=${*:1} # Join all args as one big string.
UNIT_LIST=${ALL_ARGS:-*/} # If no args provided, use */ glob instead.

# dist/ isn't tracked, so create the output folders.
mkdir -p dist/in dist/out

# Collect failed activities and fail the run at the end.
FAILED=()

# Their package-lock.json doesn't match package.json, so npm ci would fail.
# Remove each one once its lockfile is regenerated.
STALE_LOCKFILES=(D-cog DigitSpan FragmentationOfLetters JewelsPro PopTheBubbles Spin_Wheel)

# All directories with a package.json are treated as build units.
for dir in $UNIT_LIST; do (
	if [ -f "$dir/package.json" ]; then
		cd "$dir"

		# Enter the sub-project.
		name=$(basename "$PWD" | awk '{print tolower($0)}')
		echo "Building $name..."

		# Install the locked versions without running packages' install scripts.
		if [[ " ${STALE_LOCKFILES[*]} " == *" ${dir%/} "* ]]; then
			npm install --legacy-peer-deps --ignore-scripts || exit 1
		else
			npm ci --legacy-peer-deps --ignore-scripts || exit 1
		fi
		npm run build || exit 1

		# Compress for distribution and move to /dist/ directory.
		../compress_activity.sh || exit 1
		mv dist.html ../dist/in/$name.html || exit 1
		mv dist.html.b64 ../dist/out/$name.html.b64 || exit 1
	fi
) || FAILED+=("$dir"); done

# Patch for copying Jewels -> JewelsPro (if it was modified/built).
if [ -f ./dist/out/jewelspro.html.b64 ]; then
	echo "Patching jewels..."
	cp ./dist/in/jewelspro.html ./dist/in/jewels.html
	cp ./dist/out/jewelspro.html.b64 ./dist/out/jewels.html.b64
fi

if [ ${#FAILED[@]} -gt 0 ]; then
	echo "Build failed for: ${FAILED[*]}"
	exit 1
fi
