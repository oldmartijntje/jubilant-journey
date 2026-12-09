# Tests for HMS Puddle (Gallery CLXII). Stdlib Test only.
#   julia test_puddle.jl

using Test
include(joinpath(@__DIR__, "puddle_lib.jl"))
using .PuddleSub

@testset "HMS Puddle" begin
    # Timed first, so the measurement includes compiling dive_log.
    t0 = time_ns()
    r = dive_log()
    first_call = (time_ns() - t0) / 1e9

    @testset "under a second" begin
        @test first_call < 1.0
    end

    @testset "one metre and not a millimetre more" begin
        @test r.deepest == MAX_DEPTH_MM == 1000
        @test r.final_depth == 0
        for seed in (-7, 0, 1, 2, 42, 2^40)
            rr = dive_log(seed = seed)
            @test rr.deepest == 1000
            @test rr.final_depth == 0
        end
        sub = Sub()
        @test descend!(sub, 5000) == 1000
        @test sub.depth == 1000
        @test descend!(sub, 40) == 0          # the bottom says no
        @test descend!(sub, -9999) == -1000   # and the sky is not the limit either
        @test sub.depth == 0
    end

    @testset "the periscope never gets wet" begin
        @test r.min_clearance == PERISCOPE_MM - MAX_DEPTH_MM > 0
        for d in -50:10:1100
            @test periscope_clearance(d) > 0
        end
    end

    @testset "the crisis happens at 0.98 m" begin
        @test r.crisis
        @test CRISIS_MM == 980
        sub = Sub()
        descend!(sub, 979)
        @test !sub.crisis
        descend!(sub, 1)
        @test sub.crisis
        @test any(l -> occursin("CRISIS AT 0.98 m", l) && startswith(l, "[#########.] 0980 mm"), r.lines)
    end

    @testset "DIVE DIVE DIVE is four centimetres" begin
        @test DIVE_MM == 40
        @test any(l -> startswith(l, "[..........] 0040 mm") && occursin("DIVE! DIVE! DIVE!", l), r.lines)
        @test count(l -> occursin("DIVE! DIVE! DIVE!", l), r.lines) == 3
    end

    @testset "gauge" begin
        @test gauge(0) == "[..........] 0000 mm"
        @test gauge(980) == "[#########.] 0980 mm"
        @test gauge(1000) == "[##########] 1000 mm"
        @test gauge(-3) == gauge(0)
        @test gauge(1234) == gauge(1000)
    end

    @testset "sonar" begin
        @test echo_ms(1000) == 0
        @test echo_ms(0) > echo_ms(500) > 0
        sub = Sub(3)
        pings = [sonar!(sub) for _ in 1:20]
        @test all(p -> startswith(p, "sonar: pii"), pings)
        @test any(p -> occursin("duck", p), [sonar!(Sub(s)) for s in 1:50])
        sub = Sub()
        descend!(sub, 1000)
        @test occursin("it's the bottom", sonar!(sub))
        # same seed, same ducks
        @test dive_log(seed = 9).lines == dive_log(seed = 9).lines
    end

    @testset "quiet: no bells" begin
        @test !any(l -> occursin('\a', l), r.lines)
    end

    @testset "exactly one soup joke" begin
        @test count(l -> occursin("soup", l), r.lines) == 1
    end
end
