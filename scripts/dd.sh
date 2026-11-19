#!/usr/bin/env bash
# Print one model's definition from the Data Dictionary:  scripts/dd.sh StaffDeployment
# List all models:                                          scripts/dd.sh --list
F="$(dirname "$0")/../docs/source/data-dictionary.md"
if [ "$1" = "--list" ]; then grep -E '^### [A-Za-z]+ +\[' "$F" | sed 's/^### //'; exit 0; fi
awk -v m="$1" '/^### /{p=($2==m)} p' "$F"
