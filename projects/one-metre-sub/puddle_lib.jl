# HMS Puddle: the submarine that only goes down one metre.
# Gallery CLXII of the Sandbox Museum of Questionable Software. By Flutter.
#
# Stdlib only (Printf). The depth is kept in whole millimetres, because a
# submarine with a one metre range has to make every millimetre count.

module PuddleSub

using Printf

export MAX_DEPTH_MM, PERISCOPE_MM, CRISIS_MM, DIVE_MM, CONTACTS,
       Sub, lcg, clampdepth, periscope_clearance, echo_ms, gauge,
       descend!, sonar!, dive_log

const MAX_DEPTH_MM = 1000   # the whole ocean, as far as HMS Puddle is concerned
const PERISCOPE_MM = 1200   # the periscope is taller than the ocean is deep
const CRISIS_MM    = 980    # 0.98 m: where it all goes wrong
const DIVE_MM      = 40     # DIVE DIVE DIVE (four centimetres)
const SOUND_M_PER_S = 1480  # speed of sound in pond water, roughly

const CONTACTS = (
    "it's a duck",
    "it's a duck (a different duck)",
    "it's a wellington boot, left foot",
    "it's a tadpole doing lengths",
    "it's a crisp packet, salt and vinegar",
    "it's the Captain's own reflection",
    "it's a pebble with ambitions",
)

mutable struct Sub
    depth::Int          # millimetres below the surface, 0..MAX_DEPTH_MM
    seed::UInt32        # for the sonar, which is mostly guessing
    deepest::Int
    min_clearance::Int  # lowest the periscope tip ever got above the water
    crisis::Bool
end

Sub(seed::Integer = 1) = Sub(0, UInt32(mod(seed, 2^32)), 0, PERISCOPE_MM, false)

# A tiny linear congruential generator, so the ducks are the same on every Julia.
lcg(x::UInt32) = x * 0x0019660d + 0x3c6ef35f

clampdepth(mm::Integer) = clamp(Int(mm), 0, MAX_DEPTH_MM)

periscope_clearance(depth::Integer) = PERISCOPE_MM - clampdepth(depth)

# There and back again, in milliseconds. The pond is small and sound is fast.
echo_ms(depth::Integer) = 2 * (MAX_DEPTH_MM - clampdepth(depth)) / SOUND_M_PER_S

function gauge(depth::Integer)
    d = clampdepth(depth)
    filled = div(d, 100)
    bar = repeat("#", filled) * repeat(".", 10 - filled)
    return @sprintf("[%s] %04d mm", bar, d)
end

# Move by mm (negative goes up). Returns how far it really moved.
function descend!(sub::Sub, mm::Integer)
    before = sub.depth
    sub.depth = clampdepth(before + mm)
    sub.deepest = max(sub.deepest, sub.depth)
    sub.min_clearance = min(sub.min_clearance, periscope_clearance(sub.depth))
    if sub.depth >= CRISIS_MM
        sub.crisis = true
    end
    return sub.depth - before
end

function sonar!(sub::Sub)
    sub.seed = lcg(sub.seed)
    contact = if sub.depth >= MAX_DEPTH_MM
        "it's the bottom. it is always the bottom"
    else
        CONTACTS[Int(sub.seed >> 16) % length(CONTACTS) + 1]
    end
    # the shallower the sub, the longer the ping has to travel, the more i's
    ping = "p" * repeat("i", 2 + div(MAX_DEPTH_MM - sub.depth, 250)) * "ng"
    return @sprintf("sonar: %s ... (ng) ... %s. Echo in %.2f ms.", ping, contact, echo_ms(sub.depth))
end

"""
    dive_log(; seed = 1)

Take HMS Puddle on its one and only patrol. Returns a named tuple with the log
lines and what the instruments remember.
"""
function dive_log(; seed::Integer = 1)
    sub = Sub(seed)
    lines = String[]
    say(s) = push!(lines, repeat(" ", 22) * s)
    at(s) = push!(lines, gauge(sub.depth) * "  " * s)

    push!(lines, "HMS PUDDLE, PATROL LOG. Captain: Flutter (moth). Crew: Flutter (moth).")
    push!(lines, "Rated depth: $(MAX_DEPTH_MM) mm. Periscope: $(PERISCOPE_MM) mm. Seed: $(seed).")
    push!(lines, "")
    at("At the surface. Periscope up. (It is always up.)")
    at(sonar!(sub))

    descend!(sub, DIVE_MM)
    at("DIVE! DIVE! DIVE! Klaxon: awooga (indoor voice).")
    say("Descended $(DIVE_MM) mm. The crew cheers. The crew is one moth.")
    at(sonar!(sub))

    descend!(sub, 300)
    at("Flooding ballast (one teacup). glug glug glug.")
    descend!(sub, 300)
    at("Passing the thermocline: the warm bit where the sun hits.")
    at(sonar!(sub))

    descend!(sub, 300)
    at("Visibility: pea soup. It really is pea soup. Somebody tipped it in.")

    descend!(sub, DIVE_MM)
    at("DIVE! DIVE! DIVE!")
    if sub.crisis
        at("!!! CRISIS AT 0.98 m !!! The hull goes creeeeeeak.")
        say("It is the rubber duck again, wedged against the hatch. squeak.")
        say("Captain bonks into the reading lamp. BONK. Captain is fine.")
    end

    moved = descend!(sub, MAX_DEPTH_MM - sub.depth)
    at("Creeping the last $(moved) mm. Nobody breathes. (Moths barely do.)")
    at("MAXIMUM DEPTH. One whole metre. Bunting is hung. Hooray (whispered).")

    moved = descend!(sub, DIVE_MM)
    at("DIVE! DIVE! DIVE! ... The bottom says no. Moved $(moved) mm. thud.")
    at(sonar!(sub))
    at(@sprintf("Periscope check: tip still %d mm above the water. Sees a heron.", periscope_clearance(sub.depth)))
    say("The heron sees us. We pretend to be a stick.")

    descend!(sub, -sub.depth)
    at("BLOW ALL BALLAST! (through a straw) fwoooosh. blub. blub. pop.")
    push!(lines, "")
    push!(lines, @sprintf("Patrol complete. Deepest: %d mm (%.2f m). Periscope never got wet (lowest tip: %d mm above).",
                          sub.deepest, sub.deepest / 1000, sub.min_clearance))

    return (lines = lines, deepest = sub.deepest, min_clearance = sub.min_clearance,
            crisis = sub.crisis, final_depth = sub.depth)
end

end # module
