#!/bin/sh
# Ставить у зібраний Info.plist версію з package.json, а під час Archive ще й свіжий номер збірки,
# щоб кожен аплоуд у App Store Connect мав новий номер і не впирався в «build already exists».
# Викликають фази збирання: `stamp-version.sh widget` у SutinWidgets і `stamp-version.sh app` у ZamokSutin.
# Застосунок бере номер у вбудованого розширення, бо App Store вимагає, щоб вони збігалися.
set -eu
MODE="${1:?usage: stamp-version.sh widget|app}"
PB="${PLISTBUDDY:-/usr/libexec/PlistBuddy}"
PLIST="${TARGET_BUILD_DIR}/${INFOPLIST_PATH}"
PKG="${SRCROOT}/../package.json"

setkey() { "$PB" -c "Set :$1 $2" "$PLIST" 2>/dev/null || "$PB" -c "Add :$1 string $2" "$PLIST"; }

VERSION=$(sed -n 's/^[[:space:]]*"version":[[:space:]]*"\([0-9.]*\)".*/\1/p' "$PKG" | head -n 1)
case "$VERSION" in
  ''|.*|*.|*..*|*[!0-9.]*) echo "error: no valid \"version\" in package.json (expected like 0.34.0)"; exit 1 ;;
esac
setkey CFBundleShortVersionString "$VERSION"

BUILD=""
if [ "$MODE" = app ]; then
  APPEX="${TARGET_BUILD_DIR}/${PLUGINS_FOLDER_PATH}/SutinWidgets.appex"
  WPLIST="$APPEX/Info.plist"
  [ -f "$APPEX/Contents/Info.plist" ] && WPLIST="$APPEX/Contents/Info.plist"
  BUILD=$("$PB" -c "Print :CFBundleVersion" "$WPLIST")
elif [ -n "${CI_BUILD_NUMBER:-}" ]; then
  BUILD="$CI_BUILD_NUMBER"
elif [ "${ACTION:-build}" = install ]; then
  STAMP=$(date -u +%y%m%d.%H%M)
  MIN=$(echo "${STAMP#*.}" | sed 's/^0*//')
  BUILD="${STAMP%.*}.${MIN:-0}"
fi
if [ -n "$BUILD" ]; then setkey CFBundleVersion "$BUILD"; fi
echo "note: $MODE version $VERSION, build ${BUILD:-unchanged}"
