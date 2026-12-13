# awk -f loading.awk loading.txt
# The loading screen, without PHP: each step as a 20-character progress bar. For the Basement.
BEGIN { FS = "[ \t]*[|][ \t]*" }
/^[ \t]*#/ || /^[ \t]*$/ { next }
{
    pct = $1 + 0
    n = int(pct / 5)
    bar = ""
    for (i = 0; i < 20; i++) bar = bar (i < n ? "#" : ".")
    note = (seen && pct == last) ? "  (thinking)" : ((seen && pct < last) ? "  (backwards!)" : "")
    printf "[%s] %3d%%  %s%s\n", bar, pct, $2, note
    last = pct
    seen = 1
}
