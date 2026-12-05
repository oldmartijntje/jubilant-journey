#!/bin/sh
# Print a recipe from the Museum Cookbook. Usage: ./read.sh pretzel   (./read.sh --list for all)
case "$1" in --list|"") exec python3 "$(dirname "$0")/bind.py" --list ;; esac
exec python3 "$(dirname "$0")/bind.py" --text "$*"
