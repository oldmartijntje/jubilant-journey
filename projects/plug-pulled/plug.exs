# The Port Tub Harbour Authority's emergency bulletins. By Sir Bartholomew Wigglesworth III
# (Gallery CCXV), a sequel to Dusty's Port Tub Tide Table (Gallery CLXXXIV).
#
#   elixir plug.exs                        # the night of 13 December 2026, 21:47
#   elixir plug.exs 2026-12-24T08:00:00    # pull the plug at another moment
#
# Dusty's tide model is loaded first, from the original exhibit next door.

Code.require_file("../bathtub-tides/tides.ex", __DIR__)
Code.require_file("plug.ex", __DIR__)
PortTubEmergency.CLI.main(System.argv())
