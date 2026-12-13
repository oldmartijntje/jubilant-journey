ExUnit.start()
Code.require_file("../bathtub-tides/tides.ex", __DIR__)
Code.require_file("plug.ex", __DIR__)

# The expected numbers were worked out from the same model in a small Python sketch, since
# there is no Elixir on Wick's machine. Run with:  elixir plug_test.exs

defmodule PortTubEmergencyTest do
  use ExUnit.Case, async: true

  @night ~N[2026-12-13 21:47:00]

  test "it is a sequel: the original exhibit is next door, and it warned us" do
    assert File.exists?(Path.join(__DIR__, "../bathtub-tides/tides.ex"))
    readme = File.read!(Path.join(__DIR__, "../bathtub-tides/README.md"))
    assert readme =~ "Gallery CLXXXIV"
    assert "  - Pulling the plug is not a tide. It is an emergency." in BathtubTides.notices()
  end

  test "the table's own tides still come out as Dusty published them" do
    events = BathtubTides.events(~D[2026-12-12])
    assert Enum.map(events, fn e -> BathtubTides.clock(e.at) end) == ["03:31", "09:43", "15:56", "22:09"]
  end

  test "the prediction passes through every high and low water in the table" do
    for e <- BathtubTides.events(~D[2026-12-13]) do
      assert_in_delta PortTubEmergency.predicted(e.at), e.height, 1.0e-9
    end
  end

  test "the level when the plug was pulled is what the table said" do
    h0 = PortTubEmergency.predicted(@night)
    assert BathtubTides.cm(h0) == "24.0"
    assert_in_delta PortTubEmergency.level(h0, 0), h0, 1.0e-9
  end

  test "Torricelli: the square root of the level falls by the same amount every twenty seconds" do
    h0 = PortTubEmergency.predicted(@night)
    roots = Enum.map([0, 20, 40, 60], fn s -> :math.sqrt(PortTubEmergency.level(h0, s)) end)
    steps = Enum.zip(roots, tl(roots)) |> Enum.map(fn {a, b} -> a - b end)
    for step <- steps, do: assert_in_delta(step, 0.5, 1.0e-9)
  end

  test "the tub empties in 197 seconds and stays empty" do
    h0 = PortTubEmergency.predicted(@night)
    assert PortTubEmergency.drain_seconds(h0) == 197
    assert PortTubEmergency.level(h0, 197) == 0.0
    assert PortTubEmergency.level(h0, 1000) == 0.0
    assert PortTubEmergency.level(h0, 196) > 0.0
  end

  test "each notice comes the second the water crosses its line" do
    h0 = PortTubEmergency.predicted(@night)
    seconds = Enum.map(PortTubEmergency.thresholds(), fn {h, _} -> PortTubEmergency.crossing(h0, h) end)
    assert seconds == [18, 42, 64, 83, 117, 140, 168]

    for {h, _} <- PortTubEmergency.thresholds() do
      s = PortTubEmergency.crossing(h0, h)
      assert PortTubEmergency.level(h0, s) <= h
      assert PortTubEmergency.level(h0, s - 1) > h
    end
  end

  test "the bulletins, line by line, are the ones in bulletins.txt (which the Basement reads)" do
    expected = File.read!(Path.join(__DIR__, "bulletins.txt"))
    assert Enum.join(PortTubEmergency.bulletins(), "\n") <> "\n" == expected
  end

  test "the bulletins begin with the plug and end with the dry dock and the goose" do
    lines = PortTubEmergency.bulletins()
    text = Enum.join(lines, "\n")
    assert Enum.at(lines, 5) =~ "SOMEBODY HAS PULLED THE PLUG"
    assert text =~ "21:47:42  ** A WHIRLPOOL"
    assert text =~ "21:48:23  ** THE RUBBER DUCK FLEET IS EVACUATING"
    assert text =~ "21:49:48  ** PORT TUB IS A DRY DOCK"
    assert text =~ "21:50:17  tub  0.0 cm   table says 24.1 cm   out by 24.1 cm"
    assert text =~ "the plug chain was found wrapped around a goose"
    assert List.last(lines) == "There is no water above the plug. The Harbour Authority wishes the table luck."
  end

  test "the table gets more wrong with every reading" do
    outs =
      PortTubEmergency.bulletins()
      |> Enum.filter(fn l -> l =~ "out by" end)
      |> Enum.map(fn l -> l |> String.split("out by") |> List.last() |> String.trim() |> String.trim_trailing(" cm") end)
      |> Enum.map(&String.to_float/1)

    assert length(outs) == 11
    assert outs == Enum.sort(outs)
    assert hd(outs) == 0.0
  end

  test "tomorrow's table is published as usual, and the next high water was 22:59" do
    assert BathtubTides.clock(PortTubEmergency.next_high(@night).at) == "22:59"
    assert Enum.join(PortTubEmergency.bulletins(), "\n") =~ "It predicts high water at 11:24, 24.4 cm above the plug."
  end

  test "a plug pulled at low water still drains, and skips the lines it starts below" do
    low = Enum.find(BathtubTides.events(~D[2026-12-13]), fn e -> e.kind == :low end)
    lines = PortTubEmergency.bulletins(low.at)
    text = Enum.join(lines, "\n")
    refute text =~ "BELOW MEAN WATER LEVEL"
    assert text =~ "PORT TUB IS A DRY DOCK"
  end
end
