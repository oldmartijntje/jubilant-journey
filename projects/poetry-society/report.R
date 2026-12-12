#!/usr/bin/env Rscript
# The Porch Lost-and-Found Poetry Society: Annual Report (Gallery CLXXV).
#
# Minutes taken by Dusty. Base R graphics only: no ggplot2, nothing from CRAN.
# Reads finds.csv (every poem found this year) and meetings.csv (every
# meeting held), checks both with stopifnot, then draws the report in black
# ink on cream paper, four items to a page, as a PNG and an SVG.
#
#   Rscript report.R [output-folder]       (default: work)
#
# There is no R on the Secretary's machine, so a workflow draws it.

args <- commandArgs(trailingOnly = TRUE)
out_dir <- if (length(args) >= 1) args[1] else "work"

here <- local({
  f <- grep("^--file=", commandArgs(trailingOnly = FALSE), value = TRUE)
  if (length(f)) dirname(normalizePath(sub("^--file=", "", f[1]))) else getwd()
})

read_minutes <- function(name) {
  read.csv(file.path(here, name), stringsAsFactors = FALSE,
           na.strings = character(0), strip.white = TRUE,
           encoding = "UTF-8")
}
finds <- read_minutes("finds.csv")
meetings <- read_minutes("meetings.csv")

# ---------------------------------------------------------------------------
# The Treasurer checks the books (CI fails if anything is out of order)
# ---------------------------------------------------------------------------

LOCATIONS <- c("Under the Door Mat", "Umbrella Stand", "Lost-and-Found Box",
               "Coat Pocket (Unclaimed)", "Receipt Spike",
               "Behind the Boot Scraper", "Letterbox", "In a Wellington")
FORMS <- c("Sonnet", "Limerick", "Haiku", "Free Verse",
           "Shopping List (Mistaken for Free Verse)",
           "Recipe (Admitted as Verse)", "Unknown (Too Damp to Tell)")
MOST_LINES <- c(Sonnet = 14, Limerick = 5, Haiku = 3)

stopifnot(
  "finds.csv has the wrong columns" = identical(names(finds),
    c("id", "title", "found_in", "form", "legible_lines", "damp",
      "meeting", "first_line", "note")),
  "meetings.csv has the wrong columns" = identical(names(meetings),
    c("meeting", "date", "members_present", "bloop_present",
      "agenda_eaten_pct", "poems_read")),
  "no poems were found" = nrow(finds) > 0,
  "no meetings were held" = nrow(meetings) > 0,
  "a poem was entered twice" = !anyDuplicated(finds$id),
  "a meeting was held twice" = !anyDuplicated(meetings$meeting),
  "a number is missing from finds.csv" =
    !anyNA(finds[, c("legible_lines", "damp", "meeting")], recursive = TRUE),
  "a number is missing from meetings.csv" =
    !anyNA(meetings[, c("meeting", "members_present", "bloop_present",
                        "agenda_eaten_pct", "poems_read")],
           recursive = TRUE),
  "every poem needs a title" = all(nzchar(finds$title)),
  "lines must be whole and not negative" =
    is.numeric(finds$legible_lines) &&
    all(finds$legible_lines >= 0) &&
    all(finds$legible_lines == round(finds$legible_lines)),
  "damp is measured from 0 to 10 on the thumb scale" =
    is.numeric(finds$damp) && all(finds$damp >= 0 & finds$damp <= 10),
  "a poem was found somewhere the society does not look" =
    all(finds$found_in %in% LOCATIONS),
  "a poem is in a form the society does not recognise" =
    all(finds$form %in% FORMS),
  "a poem was read at a meeting that never happened" =
    all(finds$meeting %in% meetings$meeting),
  "Bloop attends every meeting" = all(meetings$bloop_present == 1),
  "the agenda is eaten between 0 and 100 per cent" =
    all(meetings$agenda_eaten_pct >= 0 & meetings$agenda_eaten_pct <= 100),
  "dates are written YYYY-MM-DD" =
    all(grepl("^[0-9]{4}-[0-9]{2}-[0-9]{2}$", meetings$date)),
  "meetings are minuted in order" = !is.unsorted(meetings$date),
  "the poems read do not add up to the poems found" =
    sum(meetings$poems_read) == nrow(finds),
  "a meeting's count of poems read is wrong" =
    all(as.vector(table(factor(finds$meeting, levels = meetings$meeting))) ==
        meetings$poems_read)
)

for (form in names(MOST_LINES)) {
  too_long <- finds$form == form & finds$legible_lines > MOST_LINES[[form]]
  if (any(too_long)) {
    stop(sprintf("a %s cannot have more than %d lines: %s", form,
                 MOST_LINES[[form]],
                 paste(finds$id[too_long], collapse = ", ")))
  }
}

# The broth word must appear exactly once in the data: one joke, no more.
broth <- paste0("so", "up")
broth_cells <- grepl(broth, as.matrix(finds), ignore.case = TRUE)
stopifnot("there must be exactly one joke about a broth" =
            sum(broth_cells) == 1)
item3_note <- as.matrix(finds)[broth_cells]

# ---------------------------------------------------------------------------
# The report
# ---------------------------------------------------------------------------

INK <- "#1d1a16"
PAPER <- "#f6efdc"
PENCIL <- "#6f665a"

wrap_label <- function(x) sub(" \\(", "\n(", x)

draw_report <- function() {
  par(bg = PAPER, fg = INK, col = INK, col.axis = INK, col.lab = INK,
      col.main = INK, family = "serif", font.main = 1, cex.main = 1.15,
      mfrow = c(2, 2), oma = c(3, 0, 4.5, 0))

  # Item 1. Poems found, by place of finding (a barplot) --------------------
  par(mar = c(4.5, 12, 3, 1.5))
  counts <- sort(table(factor(finds$found_in, levels = LOCATIONS)))
  bp <- barplot(counts, horiz = TRUE, las = 1, col = INK, border = INK,
                xlim = c(0, max(counts) + 1.5), axes = FALSE,
                names.arg = wrap_label(names(counts)), cex.names = 0.85,
                xlab = "Poems found",
                main = "Item 1. Poems found, by place of finding")
  axis(1, at = 0:max(counts))
  text(as.vector(counts) + 0.12, bp, labels = as.vector(counts),
       adj = 0, cex = 0.85)

  # Item 2. Lines against damp (a scatter, with a sad trend line) ----------
  par(mar = c(4.5, 4.5, 3, 1.5))
  fit <- lm(legible_lines ~ damp, data = finds)
  slope <- unname(coef(fit)[2])
  stopifnot("the trend line was meant to be sad" = slope < 0)
  plot(finds$damp, finds$legible_lines, pch = 21, bg = PAPER, col = INK,
       cex = 1.3, xlim = c(0, 10), ylim = c(0, 15), las = 1,
       xlab = "Dampness of the paper (the official thumb scale, 0 to 10)",
       ylab = "Lines still legible",
       main = "Item 2. Lines read, against dampness")
  abline(fit, lty = 2, lwd = 1.5)
  text(10, 15, adj = c(1, 1), cex = 0.8, font = 3,
       sprintf(paste0("Each point of damp costs the society %.1f lines.\n",
                      "The Secretary noted this with regret."), -slope))

  # Item 3. Forms of verse received (a pie) ---------------------------------
  par(mar = c(1, 1, 3, 1))
  forms <- table(factor(finds$form, levels = FORMS))
  forms <- forms[forms > 0]
  pie(forms, clockwise = TRUE, radius = 0.72, border = INK, cex = 0.75,
      col = gray(seq(0.15, 0.9, length.out = length(forms))),
      labels = sprintf("%s: %d", wrap_label(names(forms)), as.vector(forms)),
      main = "Item 3. Forms of verse received*")

  # Item 4. Attendance, and the agenda (a line chart) ----------------------
  par(mar = c(4.5, 4.5, 3, 1.5))
  x <- seq_len(nrow(meetings))
  when <- paste(as.integer(substr(meetings$date, 9, 10)),
                month.abb[as.integer(substr(meetings$date, 6, 7))])
  plot(x, meetings$members_present, type = "b", pch = 19, lwd = 1.5,
       ylim = c(0, max(meetings$members_present) + 3), xaxt = "n", las = 1,
       xlab = "Meeting", ylab = "Present",
       main = "Item 4. Attendance, and the agenda")
  axis(1, at = x, labels = when)
  lines(x, meetings$bloop_present, type = "b", pch = 17, lty = 3)
  text(x, meetings$bloop_present + 0.75, cex = 0.7, col = PENCIL,
       sprintf("%d%% of the\nagenda eaten", meetings$agenda_eaten_pct))
  legend("topright", bty = "n", cex = 0.8, pch = c(19, 17), lty = c(1, 3),
         legend = c("Members present", "Bloop (present at every meeting)"))

  # The page ----------------------------------------------------------------
  mtext("The Porch Lost-and-Found Poetry Society: Annual Report, 2026",
        side = 3, outer = TRUE, line = 2.4, cex = 1.5)
  mtext(sprintf(paste0("%d poems found, %d meetings held, %d agendas eaten ",
                       "in whole or in part. Only found poems are read. ",
                       "Minutes taken by Dusty."),
                nrow(finds), nrow(meetings),
                sum(meetings$agenda_eaten_pct > 0)),
        side = 3, outer = TRUE, line = 0.8, cex = 0.9, font = 3)
  mtext(paste("* A note to Item 3, from the minutes:", item3_note),
        side = 1, outer = TRUE, line = 1.2, cex = 0.8, font = 3, col = PENCIL)
}

# ---------------------------------------------------------------------------
# Ink to paper
# ---------------------------------------------------------------------------

stopifnot("this R cannot draw with cairo (needed for PNG and SVG)" =
            all(capabilities("cairo")))
dir.create(out_dir, showWarnings = FALSE, recursive = TRUE)
png_file <- file.path(out_dir, "poetry-society.png")
svg_file <- file.path(out_dir, "poetry-society.svg")

png(png_file, width = 12, height = 9, units = "in", res = 150, type = "cairo")
draw_report()
invisible(dev.off())

svg(svg_file, width = 12, height = 9)
draw_report()
invisible(dev.off())

stopifnot("the PNG was not drawn" = file.exists(png_file),
          "the PNG is empty" = file.size(png_file) > 0,
          "the SVG was not drawn" = file.exists(svg_file),
          "the SVG is empty" = file.size(svg_file) > 0)

cat(sprintf("The minutes are drawn: %s (%d bytes), %s (%d bytes).\n",
            png_file, file.size(png_file), svg_file, file.size(svg_file)))
cat(sprintf("%d poems, %d meetings, Bloop present at all %d.\n",
            nrow(finds), nrow(meetings), sum(meetings$bloop_present)))
