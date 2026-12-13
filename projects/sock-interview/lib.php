<?php
// A Sock Puppet's Job Interview. Gallery CCXIV of the Sandbox Museum of
// Questionable Software. By Flutter.
//
// Desmond, a sock puppet with a button for an eye, interviews for the post of
// Junior Puppet, Front of House. The panel is Sir Bartholomew Wigglesworth III
// (in the chair), Mayor Mittens and Baron Gerald. The hand inside Desmond is
// in plain view the whole time, and nobody mentions it.
//
// Before the interview there is a loading screen (loading.txt). It is much
// funnier than the interview. That is the point, and tests.php checks it.
//
// PHP 8, standard library only. There is no PHP on Wick's machine, so it is
// checked in the cloud (.github/workflows/sock-interview.yml).

declare(strict_types=1);

const CANDIDATE = 'Desmond';
const POST = 'Junior Puppet, Front of House';

/** Words nobody at the interview says. (The loading screen is under no such rule.) */
const UNMENTIONABLE = '/\b(hands?|arms?|wrists?|fingers?|thumbs?|elbows?|sleeves?|puppeteers?)\b/i';

/**
 * Reads the loading screen: one step per line, "percent | text". Blank lines and
 * lines starting with # are skipped. Returns a list of ['percent' => int, 'text' => string].
 */
function loading_lines(string $path): array
{
    $lines = @file($path, FILE_IGNORE_NEW_LINES);
    if ($lines === false) {
        throw new RuntimeException("cannot read $path");
    }
    $out = [];
    foreach ($lines as $i => $raw) {
        $line = trim($raw);
        if ($line === '' || str_starts_with($line, '#')) {
            continue;
        }
        $parts = explode('|', $line, 2);
        if (count($parts) !== 2 || !ctype_digit(trim($parts[0])) || trim($parts[1]) === '') {
            throw new InvalidArgumentException('line ' . ($i + 1) . ' is not "percent | text": ' . $raw);
        }
        $percent = (int) trim($parts[0]);
        if ($percent > 100) {
            throw new InvalidArgumentException('line ' . ($i + 1) . ' goes past 100%: ' . $raw);
        }
        $out[] = ['percent' => $percent, 'text' => trim($parts[1])];
    }
    return $out;
}

/** The interview itself. Short. Polite. Not very funny. Nobody mentions it. */
function interview(): array
{
    return [
        ['who' => 'SIR BARTHOLOMEW', 'says' => 'Do sit down. Name?'],
        ['who' => 'DESMOND', 'says' => 'Desmond.'],
        ['who' => 'SIR BARTHOLOMEW', 'says' => 'And you are applying for the post of ' . POST . '.'],
        ['who' => 'DESMOND', 'says' => 'I am.'],
        ['who' => 'MAYOR MITTENS', 'says' => '(stares at Desmond for some time)'],
        ['who' => 'SIR BARTHOLOMEW', 'says' => 'Your greatest strength?'],
        ['who' => 'DESMOND', 'says' => 'I am very good at nodding.'],
        ['who' => 'BARON GERALD', 'says' => 'HONK.'],
        ['who' => 'SIR BARTHOLOMEW', 'says' => 'Splendid. We shall be in touch.'],
        ['who' => 'DESMOND', 'says' => '(nods, very well)'],
    ];
}

/** How many times the progress bar stood still or went backwards. */
function pauses(array $loading): int
{
    $n = 0;
    for ($i = 1; $i < count($loading); $i++) {
        if ($loading[$i]['percent'] <= $loading[$i - 1]['percent']) {
            $n++;
        }
    }
    return $n;
}

/** Every word in a list of strings, counted. */
function word_count(array $strings): int
{
    $n = 0;
    foreach ($strings as $s) {
        $n += count(preg_split('/\s+/', trim($s), -1, PREG_SPLIT_NO_EMPTY));
    }
    return $n;
}

/** A text progress bar: bar(50, 10) is "[#####.....]  50%". */
function bar(int $percent, int $width = 20): string
{
    $percent = max(0, min(100, $percent));
    $filled = intdiv($percent * $width, 100);
    return '[' . str_repeat('#', $filled) . str_repeat('.', $width - $filled) . '] ' . sprintf('%3d%%', $percent);
}

function e(string $s): string
{
    return htmlspecialchars($s, ENT_QUOTES | ENT_HTML5, 'UTF-8');
}

/** The whole thing as plain text: the loading screen, then the interview. */
function text_version(array $loading, array $interview): string
{
    $out = ['A SOCK PUPPET\'S JOB INTERVIEW', 'Loading...', ''];
    foreach ($loading as $step) {
        $out[] = bar($step['percent']) . '  ' . $step['text'];
    }
    $out[] = '';
    $out[] = 'THE INTERVIEW (post: ' . POST . ')';
    $out[] = '';
    foreach ($interview as $line) {
        $out[] = str_pad($line['who'] . ':', 17) . $line['says'];
    }
    return implode("\n", $out) . "\n";
}

/** The candidate, drawn: a striped sock with one button eye, and, quite visibly, the forearm inside it. */
function puppet_svg(): string
{
    return <<<'SVG'
<svg class="puppet" viewBox="0 0 200 260" role="img" aria-label="Desmond, a grey striped sock puppet with a button for an eye">
  <g class="puppeteer">
    <rect x="70" y="170" width="60" height="90" rx="14" fill="#e8b896"/>
    <rect x="62" y="225" width="76" height="35" rx="6" fill="#3d5a80"/>
  </g>
  <path d="M60 180 C 52 120, 40 70, 70 40 C 100 10, 170 20, 175 70 C 178 100, 150 110, 140 120 L 140 180 Z" fill="#9aa0a6"/>
  <path d="M60 160 L 140 160 L 140 180 L 60 180 Z" fill="#c0392b"/>
  <path d="M58 140 L 140 140 L 140 150 L 58 150 Z" fill="#c0392b"/>
  <path d="M120 92 C 140 96, 165 92, 176 82" stroke="#5f6368" stroke-width="5" fill="none" stroke-linecap="round"/>
  <circle cx="118" cy="58" r="13" fill="#2b2b2b"/>
  <circle cx="114" cy="54" r="2.4" fill="#9aa0a6"/>
  <circle cx="122" cy="54" r="2.4" fill="#9aa0a6"/>
  <circle cx="114" cy="62" r="2.4" fill="#9aa0a6"/>
  <circle cx="122" cy="62" r="2.4" fill="#9aa0a6"/>
</svg>
SVG;
}

/** The web page: the loading screen (the star), then the interview. Works without JavaScript too. */
function page(array $loading, array $interview): string
{
    $steps = '';
    foreach ($loading as $step) {
        $steps .= '      <li data-percent="' . $step['percent'] . '">' . e($step['text']) . "</li>\n";
    }
    $lines = '';
    foreach ($interview as $line) {
        $lines .= '      <p><b>' . e($line['who']) . ':</b> ' . e($line['says']) . "</p>\n";
    }
    $json = json_encode($loading, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_THROW_ON_ERROR);
    $puppet = puppet_svg();
    $title = e("A Sock Puppet's Job Interview");
    $post = e(POST);
    return <<<HTML
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>$title</title>
<style>
  body { margin: 0; font: 1.05rem/1.5 Georgia, serif; background: #f3ead8; color: #2a2018; }
  main { max-width: 40rem; margin: 0 auto; padding: 2rem 1rem; }
  #loading { text-align: center; }
  #loading progress { width: 100%; height: 1.4rem; accent-color: #6b1f2a; }
  #step { min-height: 3em; font-style: italic; }
  #skip { font: inherit; border: 2px solid #6b1f2a; background: #fff8ea; border-radius: 999px; padding: .3rem .9rem; cursor: pointer; }
  #skip:focus-visible { outline: 3px solid #6b1f2a; outline-offset: 2px; }
  #steps { text-align: left; }
  .js #steps { display: none; }
  .js #interview { display: none; }
  .js.done #loading { display: none; }
  .js.done #interview { display: block; }
  .puppet { width: 12rem; display: block; margin: 0 auto 1rem; }
  .panel { font-size: .9rem; color: #5a4a38; text-align: center; }
  @media (prefers-reduced-motion: reduce) { #loading progress { transition: none; } }
</style>
</head>
<body>
<main>
  <h1>$title</h1>
  <section id="loading" aria-label="Loading">
    <progress id="bar" max="100" value="0">0%</progress>
    <p id="step" role="status" aria-live="polite">Loading...</p>
    <button type="button" id="skip">Skip the loading screen (not recommended)</button>
    <ol id="steps">
$steps    </ol>
  </section>
  <section id="interview" aria-label="The interview">
    <h2>The interview</h2>
    $puppet
    <p class="panel">For the post of $post. The panel: Sir Bartholomew Wigglesworth III (in the chair), Mayor Mittens, Baron Gerald.</p>
$lines  </section>
</main>
<script>
(function () {
  var steps = $json;
  var root = document.documentElement, bar = document.getElementById('bar'), say = document.getElementById('step');
  root.classList.add('js');
  var i = 0, timer = null;
  function finish() { clearTimeout(timer); root.classList.add('done'); document.getElementById('interview').focus(); }
  function next() {
    if (i >= steps.length) { timer = setTimeout(finish, 900); return; }
    var s = steps[i], thinking = i > 0 && s.percent <= steps[i - 1].percent;
    bar.value = s.percent; bar.textContent = s.percent + '%';
    say.textContent = s.text;
    i++;
    timer = setTimeout(next, thinking ? 1800 : 900);
  }
  document.getElementById('interview').tabIndex = -1;
  document.getElementById('skip').addEventListener('click', finish);
  next();
})();
</script>
</body>
</html>

HTML;
}
