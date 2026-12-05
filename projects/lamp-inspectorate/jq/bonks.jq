# The monthly bonk chart. Optional: --argjson height 15 --arg ink '@'
include "lib";
bonk_chart($ARGS.named.height // 10; $ARGS.named.ink // "#"),
bonkers_by_inspector($ARGS.named.ink // "#")
