#!/bin/bash
cd "$(dirname "$0")" || exit 1

if ! command -v node >/dev/null 2>&1; then
  echo
  echo " You need a free program called Node first."
  echo " I'm opening its download page now. Install it,"
  echo " then double-click this file again."
  echo
  open "https://nodejs.org/en/download"
  exit 1
fi

node scripts/start.mjs
