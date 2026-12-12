# The Port Tub Tide Table. By Dusty (Gallery CLXXXIV).
#
#   elixir tides.exs                  # today's tides
#   elixir tides.exs 2026-12-24       # another day
#   elixir tides.exs 2026-12-24 --week
#
# The model lives in tides.ex. This script only reads the arguments.

Code.require_file("tides.ex", __DIR__)
BathtubTides.CLI.main(System.argv())
