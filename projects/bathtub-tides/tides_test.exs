ExUnit.start()
Code.require_file("tides.ex", __DIR__)

# The expected times were worked out by hand from the same model (and checked
# against a small Python sketch of it), since there is no Elixir on Wick's machine.
# Run with:  elixir tides_test.exs

defmodule BathtubTidesTest do
  use ExUnit.Case, async: true

  defp summary(date) do
    Enum.map(BathtubTides.events(date), fn e -> {e.kind, BathtubTides.clock(e.at)} end)
  end

  test "the first high water is two hours after the agreed new moon" do
    assert BathtubTides.first_high() == ~N[2000-01-06 20:14:00]
    assert BathtubTides.event(0).kind == :high
    assert BathtubTides.event(1).kind == :low
    assert BathtubTides.event(-1).kind == :low
  end

  test "the tides on the day of the agreed new moon" do
    assert summary(~D[2000-01-06]) ==
             [low: "01:36", high: "07:48", low: "14:01", high: "20:14"]
  end

  test "tonight's tides (12 December 2026)" do
    assert summary(~D[2026-12-12]) ==
             [low: "03:31", high: "09:43", low: "15:56", high: "22:09"]
  end

  test "the days before the agreed new moon work too" do
    assert summary(~D[1999-12-31]) ==
             [high: "02:45", low: "08:58", high: "15:11", low: "21:23"]
  end

  test "a day with only three tides (high water slips about fifty minutes a day)" do
    counts = Enum.map(0..30, fn n -> length(BathtubTides.events(Date.add(~D[2026-12-01], n))) end)
    assert Enum.all?(counts, fn c -> c in [3, 4] end)
    assert 3 in counts
  end

  test "spring tides at the full duck on Christmas Eve" do
    [low, high | _] = BathtubTides.events(~D[2026-12-24])
    assert low.kind == :low
    assert_in_delta low.height, 11.0, 0.05
    assert_in_delta high.height, 29.0, 0.05
    assert BathtubTides.phase(~N[2026-12-24 12:00:00]) == "Full Duck"
    assert BathtubTides.strength(~D[2026-12-24]) == "Spring tides"
  end

  test "the duck's phase and the strength tonight" do
    assert BathtubTides.phase(~N[2026-12-12 12:00:00]) == "Waxing Crescent Duck"
    assert BathtubTides.strength(~D[2026-12-12]) == "Middling tides"
    assert BathtubTides.phase(~N[2000-01-06 12:00:00]) == "New Duck"
  end

  test "neap tides come round at the quarters" do
    strengths = Enum.map(0..29, fn n -> BathtubTides.strength(Date.add(~D[2026-12-01], n)) end)
    assert "Neap tides" in strengths
    assert "Spring tides" in strengths
  end

  test "the tub never overflows and never runs dry (nobody has got in)" do
    for n <- 0..60, e <- BathtubTides.events(Date.add(~D[2026-11-01], n)) do
      assert e.height > 10.9 and e.height < 29.1
      assert e.height < BathtubTides.overflow()
      if e.kind == :high, do: assert(e.height > BathtubTides.mean())
      if e.kind == :low, do: assert(e.height < BathtubTides.mean())
    end
  end

  test "the printed table" do
    text = Enum.join(BathtubTides.table(~D[2026-12-12], 1), "\n")
    assert text =~ "PORT TUB TIDE TABLE"
    assert text =~ "Saturday 12 December 2026   Waxing Crescent Duck   Middling tides"
    assert text =~ "  High water  09:43   26.9 cm"
    assert text =~ "  Low water   15:56   13.4 cm"
    assert text =~ "Overflow at 38.0 cm."
  end

  test "Baron Gerald is mentioned once, as a warning" do
    text = Enum.join(BathtubTides.table(~D[2026-12-12], 7), "\n")
    assert length(String.split(text, "Baron Gerald")) == 2
    assert text =~ "WARNING: a goose, Baron Gerald"
  end

  test "a week is seven days" do
    lines = BathtubTides.table(~D[2026-12-12], 7)
    assert Enum.count(lines, fn l -> l =~ " Duck   " end) == 7
    assert Enum.any?(lines, fn l -> String.starts_with?(l, "Friday 18 December 2026") end)
  end
end
