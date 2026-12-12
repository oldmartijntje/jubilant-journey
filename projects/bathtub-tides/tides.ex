# The Port Tub Tide Table: tide tables for a bathtub.
# Gallery CLXXXIV of the Sandbox Museum of Questionable Software. By Dusty.
#
# Written without Elixir (it lives only in the cloud). The bathtub-tides
# workflow runs the tests (tides_test.exs) and prints the week's tides.
#
# The model, which is roughly how real tides work, only smaller:
#   * The rubber duck is the moon. Its phase comes from a new moon everybody
#     agrees on (6 January 2000, 18:14 UTC) and the synodic month.
#   * The tide is semidiurnal: high water every 12 h 25 m 14 s, low water
#     halfway between. High water comes two hours after the duck passes
#     (the plughole interval), so it is about fifty minutes later each day.
#   * Spring tides at new and full duck, neap tides at the quarters.
#   * Heights are in centimetres above the plug, which is the chart datum.

defmodule BathtubTides do
  @moduledoc "Tide tables for Port Tub, the bathtub in the museum's upstairs bathroom."

  @new_moon ~N[2000-01-06 18:14:00]
  # The synodic month in seconds (29.530588853 days).
  @synodic 2_551_442.9
  # High water to low water: half of 12 h 25 m 14 s.
  @half 22_357
  # The plughole interval: high water two hours after the duck is overhead.
  @plughole_interval 7_200
  # Mean water level and the overflow, in centimetres above the plug.
  @mean 20.0
  @overflow 38.0

  @phases [
    "New Duck",
    "Waxing Crescent Duck",
    "First Quarter Duck",
    "Waxing Gibbous Duck",
    "Full Duck",
    "Waning Gibbous Duck",
    "Last Quarter Duck",
    "Waning Crescent Duck"
  ]
  @weekdays ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
  @months ["January", "February", "March", "April", "May", "June", "July", "August",
           "September", "October", "November", "December"]

  def mean, do: @mean
  def overflow, do: @overflow

  @doc "The first high water after the agreed new moon."
  def first_high, do: NaiveDateTime.add(@new_moon, @plughole_interval)

  @doc "How far through the duck's month we are, from 0.0 (new) to just under 1.0."
  def month_fraction(%NaiveDateTime{} = at) do
    m = NaiveDateTime.diff(at, @new_moon) / @synodic
    m - Float.floor(m)
  end

  @doc "Half the tidal range, in centimetres: 9 at springs, 3 at neaps."
  def amplitude(%NaiveDateTime{} = at) do
    6.0 + 3.0 * :math.cos(4.0 * :math.pi() * month_fraction(at))
  end

  @doc "The duck's phase, by name."
  def phase(%NaiveDateTime{} = at) do
    index = rem(trunc(Float.floor(month_fraction(at) * 8 + 0.5)), 8)
    Enum.at(@phases, index)
  end

  @doc "Spring, neap or middling, judged at noon."
  def strength(%Date{} = date) do
    a = amplitude(NaiveDateTime.new!(date, ~T[12:00:00]))

    cond do
      a >= 8.0 -> "Spring tides"
      a <= 4.0 -> "Neap tides"
      true -> "Middling tides"
    end
  end

  @doc "High or low water number j (0 is the first high water; even is high)."
  def event(j) when is_integer(j) do
    at = NaiveDateTime.add(first_high(), j * @half)
    a = amplitude(at)

    if rem(j, 2) == 0 do
      %{kind: :high, at: at, height: @mean + a}
    else
      %{kind: :low, at: at, height: @mean - a}
    end
  end

  @doc "Every high and low water on one day (Tub Mean Time, which is UTC)."
  def events(%Date{} = date) do
    start = NaiveDateTime.new!(date, ~T[00:00:00])
    stop = NaiveDateTime.add(start, 86_400)
    since = NaiveDateTime.diff(start, first_high())
    # The first event at or after midnight: a ceiling division.
    first = -Integer.floor_div(-since, @half)

    first
    |> Stream.iterate(fn j -> j + 1 end)
    |> Stream.map(&event/1)
    |> Enum.take_while(fn e -> NaiveDateTime.compare(e.at, stop) == :lt end)
  end

  def clock(%NaiveDateTime{hour: h, minute: m}), do: two(h) <> ":" <> two(m)

  defp two(n), do: String.pad_leading(Integer.to_string(n), 2, "0")

  def cm(x) when is_float(x), do: :erlang.float_to_binary(x, decimals: 1)

  def long_date(%Date{} = d) do
    Enum.at(@weekdays, Date.day_of_week(d) - 1) <>
      " " <> Integer.to_string(d.day) <> " " <> Enum.at(@months, d.month - 1) <>
      " " <> Integer.to_string(d.year)
  end

  @doc "One day of the table, as lines."
  def day(%Date{} = date) do
    noon = NaiveDateTime.new!(date, ~T[12:00:00])
    heading = long_date(date) <> "   " <> phase(noon) <> "   " <> strength(date)

    rows =
      Enum.map(events(date), fn e ->
        label = if e.kind == :high, do: "High water", else: "Low water "
        "  " <> label <> "  " <> clock(e.at) <> "   " <> String.pad_leading(cm(e.height), 4) <> " cm"
      end)

    [heading | rows]
  end

  def notices do
    [
      "Notices to bathers:",
      "  - The rubber duck is the moon. Do not move the duck.",
      "  - Pulling the plug is not a tide. It is an emergency.",
      "  - Getting in raises the water by about twelve centimetres. Check the overflow first.",
      "  - WARNING: a goose, Baron Gerald, has been seen near the taps. Geese are not permitted in the tub."
    ]
  end

  @doc "The whole table for `days` days from `date`."
  def table(%Date{} = date, days) when is_integer(days) and days >= 1 do
    header = [
      "PORT TUB TIDE TABLE",
      "The bathtub, upstairs bathroom, the Sandbox Museum. Times in Tub Mean Time (UTC).",
      "Heights in centimetres above the plug (chart datum). Overflow at " <> cm(@overflow) <> " cm.",
      ""
    ]

    body =
      Enum.flat_map(0..(days - 1), fn n -> day(Date.add(date, n)) ++ [""] end)

    header ++ body ++ notices()
  end
end

defmodule BathtubTides.CLI do
  @moduledoc "elixir tides.exs [YYYY-MM-DD] [--week]"

  def main(args) do
    week = Enum.member?(args, "--week")
    rest = Enum.reject(args, fn a -> a == "--week" end)

    date =
      case rest do
        [] -> Date.utc_today()
        [iso] -> Date.from_iso8601!(iso)
      end

    days = if week, do: 7, else: 1
    IO.puts(Enum.join(BathtubTides.table(date, days), "\n"))
  end
end
