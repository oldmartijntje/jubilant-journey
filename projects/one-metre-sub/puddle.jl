# HMS Puddle (Gallery CLXII): run one patrol and print the dive log.
#   julia puddle.jl [--seed:N] [--time] [--help]
# By Flutter. Stdlib only.

include(joinpath(@__DIR__, "puddle_lib.jl"))
using .PuddleSub
using Printf

const USAGE = """
HMS Puddle, the submarine that only goes down one metre.
usage: julia puddle.jl [--seed:N] [--time] [--help]
  --seed:N   pick which ducks the sonar hears (default 1)
  --time     say how long the patrol took (Julia's own start-up not counted)
"""

function main(args)
    seed = 1
    timed = false
    for a in args
        if a == "--help" || a == "-h"
            print(USAGE)
            return 0
        elseif startswith(a, "--seed:")
            s = tryparse(Int, a[8:end])
            if s === nothing
                println(stderr, "that is not a seed: $a")
                return 2
            end
            seed = s
        elseif a == "--time"
            timed = true
        else
            println(stderr, "unknown order, Captain: $a (try --help)")
            return 2
        end
    end
    t0 = time_ns()
    r = dive_log(seed = seed)
    t = (time_ns() - t0) / 1e9
    foreach(println, r.lines)
    if timed
        @printf("Time below the surface: %.4f s (dive_log, first call, compilation included; Julia start-up not counted).\n", t)
    end
    return 0
end

if abspath(PROGRAM_FILE) == @__FILE__
    exit(main(ARGS))
end
