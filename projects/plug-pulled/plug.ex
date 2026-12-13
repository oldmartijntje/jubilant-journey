# The Port Tub Harbour Authority: emergency bulletins on the night somebody pulled the plug.
# Gallery CCXV of the Sandbox Museum of Questionable Software. By Sir Bartholomew Wigglesworth III.
#
# A sequel to Dusty's Port Tub Tide Table (Gallery CLXXXIV, projects/bathtub-tides/), whose
# notices to bathers warned: "Pulling the plug is not a tide. It is an emergency."
# It was not listened to.
#
# Dusty's model (tides.ex, BathtubTides) is loaded first and gives the column "table says":
# what the tide table believes the water is doing. The tub itself drains as water does
# through a hole (Torricelli): the square root of the level falls at a steady rate, so it
# goes slowly at first, then all at once, then slowly again at the very end.
#
# Written without Elixir (it lives only in the cloud), like the original. The plug-pulled
# workflow runs the tests (plug_test.exs) and checks the bulletins against bulletins.txt,
# which the Basement reads aloud.

defmodule PortTubEmergency do
  @moduledoc "Emergency bulletins for Port Tub, the bathtub upstairs, after the plug is pulled."

  # The night it happened, in Tub Mean Time (which is UTC).
  @plug_pulled ~N[2026-12-13 21:47:00]
  # The drain: the square root of the level (in cm) falls by this much a second, twice over.
  @k 0.05
  # A reading every twenty seconds, which is as fast as the Harbour Authority can write.
  @every 20

  @thresholds [
    {20.0,
     "BELOW MEAN WATER LEVEL. An ordinary tide takes about three hours to fall this far. This one took {s} seconds."},
    {15.0, "A WHIRLPOOL has formed over the drain. Small craft (soap) are advised to keep well clear."},
    {11.0, "LOWER THAN ANY LOW WATER IN THE TABLE. The tide table and the tub no longer agree about anything."},
    {8.0,
     "THE RUBBER DUCK FLEET IS EVACUATING towards the taps. The duck is the moon. The moon is being evacuated."},
    {4.0, "The soap has run aground off the drain. It is safe, and slippery."},
    {2.0, "A goose has been seen near the taps, holding a small chain. He says it was not him. HONK."},
    {0.5, "PORT TUB IS A DRY DOCK. The harbour is closed until further notice."}
  ]

  def plug_pulled, do: @plug_pulled
  def thresholds, do: @thresholds

  @doc "What the tide table believes the level is at any moment: a cosine from one of Dusty's tides to the next."
  def predicted(%NaiveDateTime{} = t) do
    half = NaiveDateTime.diff(BathtubTides.event(1).at, BathtubTides.event(0).at)
    j = Integer.floor_div(NaiveDateTime.diff(t, BathtubTides.first_high()), half)
    e1 = BathtubTides.event(j)
    e2 = BathtubTides.event(j + 1)
    since = NaiveDateTime.diff(t, e1.at)
    (e1.height + e2.height) / 2 + (e1.height - e2.height) / 2 * :math.cos(:math.pi() * since / half)
  end

  @doc "The real level, s seconds after the plug was pulled from a level of h0 cm."
  def level(h0, 0), do: h0

  def level(h0, s) do
    r = :math.sqrt(h0) - @k * s / 2

    if r > 0 do
      r * r
    else
      0.0
    end
  end

  @doc "The first whole second at which the level is at or below h cm."
  def crossing(h0, h), do: ceil_int(2 * (:math.sqrt(h0) - :math.sqrt(h)) / @k)

  @doc "How many seconds the tub takes to empty from h0 cm (rounded up)."
  def drain_seconds(h0), do: ceil_int(2 * :math.sqrt(h0) / @k)

  defp ceil_int(x), do: trunc(Float.ceil(x))

  def clock(%NaiveDateTime{} = t0, s) do
    t0 |> NaiveDateTime.add(s) |> NaiveDateTime.to_time() |> Time.to_string()
  end

  defp pad(x), do: String.pad_leading(BathtubTides.cm(x), 4)

  defp reading(t0, h0, s) do
    lv = level(h0, s)
    p = predicted(NaiveDateTime.add(t0, s))

    clock(t0, s) <>
      "  tub " <> pad(lv) <> " cm   table says " <> pad(p) <> " cm   out by " <> pad(p - lv) <> " cm"
  end

  @doc "The next high water the table expects after t0."
  def next_high(%NaiveDateTime{} = t0) do
    date = NaiveDateTime.to_date(t0)

    (BathtubTides.events(date) ++ BathtubTides.events(Date.add(date, 1)))
    |> Enum.find(fn e -> e.kind == :high and NaiveDateTime.compare(e.at, t0) == :gt end)
  end

  @doc "Every bulletin, as lines, for a plug pulled at t0."
  def bulletins(t0 \\ @plug_pulled) do
    h0 = predicted(t0)
    finish = drain_seconds(h0)

    seconds =
      Stream.iterate(0, fn s -> s + @every end)
      |> Enum.take_while(fn s -> s < finish end)

    readings = Enum.map(seconds ++ [finish], fn s -> {s, 0, reading(t0, h0, s)} end)

    notices =
      for {h, msg} <- @thresholds, h < h0 do
        s = crossing(h0, h)
        {s, 1, clock(t0, s) <> "  ** " <> String.replace(msg, "{s}", Integer.to_string(s))}
      end

    log =
      (readings ++ notices)
      |> Enum.sort_by(fn {s, order, _line} -> {s, order} end)
      |> Enum.map(fn {_s, _order, line} -> line end)

    date = NaiveDateTime.to_date(t0)
    tomorrow = Date.add(date, 1)
    expected = next_high(t0)
    first_high = Enum.find(BathtubTides.events(tomorrow), fn e -> e.kind == :high end)

    [
      "PORT TUB HARBOUR AUTHORITY: EMERGENCY BULLETINS",
      "The bathtub, upstairs bathroom, the Sandbox Museum. Times in Tub Mean Time (UTC).",
      "A sequel to the Port Tub Tide Table (Gallery CLXXXIV, by Dusty), whose model gives the column 'table says'.",
      "",
      BathtubTides.long_date(date),
      clock(t0, 0) <> "  ** SOMEBODY HAS PULLED THE PLUG. This is not a tide. Repeat: THIS IS NOT A TIDE."
    ] ++
      log ++
      [
        "",
        "The tub drained in " <> Integer.to_string(finish) <> " seconds, from " <> BathtubTides.cm(h0) <>
          " cm. The table was expecting high water at " <> BathtubTides.clock(expected.at) <> ", " <>
          BathtubTides.cm(expected.height) <> " cm.",
        "BOARD OF INQUIRY: the plug chain was found wrapped around a goose. The goose has been asked to wait in the hall.",
        "The tide table for " <> BathtubTides.long_date(tomorrow) <> " is published as usual. It predicts high water at " <>
          BathtubTides.clock(first_high.at) <> ", " <> BathtubTides.cm(first_high.height) <> " cm above the plug.",
        "There is no water above the plug. The Harbour Authority wishes the table luck."
      ]
  end
end

defmodule PortTubEmergency.CLI do
  @moduledoc "elixir plug.exs [YYYY-MM-DDTHH:MM:SS]"

  def main(args) do
    t0 =
      case args do
        [] -> PortTubEmergency.plug_pulled()
        [iso] -> NaiveDateTime.from_iso8601!(iso)
      end

    IO.puts(Enum.join(PortTubEmergency.bulletins(t0), "\n"))
  end
end
