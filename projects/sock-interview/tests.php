<?php
// The checks for A Sock Puppet's Job Interview. Plain assert-style checks, no framework.
//   php projects/sock-interview/tests.php      (exits 1 if any check fails)
// By Flutter.

declare(strict_types=1);
require __DIR__ . '/lib.php';

$passed = 0;
$failures = [];

function check(string $name, bool $ok): void
{
    global $passed, $failures;
    if ($ok) {
        $passed++;
        echo "  ok    $name\n";
    } else {
        $failures[] = $name;
        echo "  FAIL  $name\n";
    }
}

function throws(callable $f, string $class): bool
{
    try {
        $f();
    } catch (Throwable $t) {
        return $t instanceof $class;
    }
    return false;
}

echo "Checking A Sock Puppet's Job Interview\n";

$loading = loading_lines(__DIR__ . '/loading.txt');
$interview = interview();
$loadingText = array_column($loading, 'text');
$interviewText = array_column($interview, 'says');

// The loading screen
check('the loading screen has at least 30 steps', count($loading) >= 30);
check('it starts at 0%', $loading[0]['percent'] === 0);
check('it ends at 100%', $loading[count($loading) - 1]['percent'] === 100);
check('every step is between 0% and 100%', count(array_filter($loading, fn ($s) => $s['percent'] < 0 || $s['percent'] > 100)) === 0);
check('it reticulates buttons', in_array('Reticulating buttons...', $loadingText, true));
check('it locates the hand', in_array('Locating the hand...', $loadingText, true));
check('the progress bar stops to think at least 5 times', pauses($loading) >= 5);
$backwards = 0;
for ($i = 1; $i < count($loading); $i++) {
    if ($loading[$i]['percent'] < $loading[$i - 1]['percent']) {
        $backwards++;
    }
}
check('and goes backwards at least once (Mayor Mittens)', $backwards >= 1);
check('no two steps say the same thing', count(array_unique($loadingText)) === count($loadingText));

// The twist: the loading screen is funnier than the interview
check('the loading screen has more than twice as many lines as the interview', count($loading) > 2 * count($interview));
check('and more than twice as many words', word_count($loadingText) > 2 * word_count($interviewText));
$jokes = fn (array $lines) => count(array_filter($lines, fn ($l) => preg_match('/(Gerald|Mittens|Bloop|sock|button|hand|lint|semicolon)/i', $l) === 1));
check('and more than twice as many jokes (lines about Gerald, Mittens, Bloop, socks, buttons, the hand, lint or semicolons)',
    $jokes($loadingText) > 2 * $jokes($interviewText));

// Nobody mentions it
foreach ($interview as $n => $line) {
    check('interview line ' . ($n + 1) . ' does not mention it', preg_match(UNMENTIONABLE, $line['says']) === 0);
}
check('the loading screen, on the other hand, does', count(preg_grep(UNMENTIONABLE, $loadingText)) >= 3);

// The interview
check('the interview is ten lines', count($interview) === 10);
check('Sir Bartholomew is in the chair (he speaks first and last but one)', $interview[0]['who'] === 'SIR BARTHOLOMEW' && $interview[8]['who'] === 'SIR BARTHOLOMEW');
check('Baron Gerald says only HONK', array_column(array_filter($interview, fn ($l) => $l['who'] === 'BARON GERALD'), 'says') === ['HONK.']);
check('the candidate is Desmond', in_array('Desmond.', $interviewText, true) && CANDIDATE === 'Desmond');

// The little helpers
check('bar(50, 10)', bar(50, 10) === '[#####.....]  50%');
check('bar(0, 4)', bar(0, 4) === '[....]   0%');
check('bar(100, 4)', bar(100, 4) === '[####] 100%');
check('bar keeps within 0 and 100', bar(150, 4) === '[####] 100%' && bar(-5, 4) === '[....]   0%');
check('pauses counts standing still and going backwards', pauses([['percent' => 0], ['percent' => 0], ['percent' => 5], ['percent' => 3]]) === 2);
check('word_count', word_count(['one two', '  three  ', '']) === 3);
check('e escapes', e('<b>"Desmond" & \'co\'</b>') === '&lt;b&gt;&quot;Desmond&quot; &amp; &apos;co&apos;&lt;/b&gt;');

// Reading the loading file
$tmp = tempnam(sys_get_temp_dir(), 'sock');
file_put_contents($tmp, "# a comment\n\n5 | One.\n 10|Two... \n");
check('comments and blanks are skipped, spaces trimmed', loading_lines($tmp) === [['percent' => 5, 'text' => 'One.'], ['percent' => 10, 'text' => 'Two...']]);
file_put_contents($tmp, "five | One.\n");
check('a step without a number is refused', throws(fn () => loading_lines($tmp), InvalidArgumentException::class));
file_put_contents($tmp, "101 | Too far.\n");
check('a step past 100% is refused', throws(fn () => loading_lines($tmp), InvalidArgumentException::class));
file_put_contents($tmp, "10 |\n");
check('a step with nothing to say is refused', throws(fn () => loading_lines($tmp), InvalidArgumentException::class));
unlink($tmp);
check('a missing file is refused', throws(fn () => loading_lines(__DIR__ . '/no-such-file.txt'), RuntimeException::class));

// The page
$html = page($loading, $interview);
check('the page is HTML', str_starts_with($html, "<!DOCTYPE html>\n") && str_contains($html, '<html lang="en">'));
check('every loading step is on the page, escaped', count(array_filter($loadingText, fn ($t) => !str_contains($html, e($t)))) === 0);
check('every interview line is on the page, escaped', count(array_filter($interviewText, fn ($t) => !str_contains($html, e($t)))) === 0);
check('the puppet is drawn, and so, plainly, is the forearm in it', str_contains($html, '<svg class="puppet"') && str_contains($html, '<g class="puppeteer">'));
check('the puppet\'s description does not mention it either', preg_match('/aria-label="([^"]*)"/', puppet_svg(), $m) === 1 && preg_match(UNMENTIONABLE, $m[1]) === 0);
check('there is a skip button', str_contains($html, '<button type="button" id="skip">'));
check('the step text is announced politely', str_contains($html, 'role="status" aria-live="polite"'));
check('reduced motion is respected', str_contains($html, 'prefers-reduced-motion'));
check('nothing is loaded from elsewhere', preg_match('#(https?:)?//[a-z0-9.-]+\.[a-z]{2,}#i', $html) === 0);
check('the steps are handed to the script as JSON', preg_match('/var steps = (\[.*?\]);/s', $html, $m) === 1 && json_decode($m[1], true) === $loading);

// The plain-text version
$text = text_version($loading, $interview);
$textLines = explode("\n", rtrim($text, "\n"));
check('the text version has every step and every line', count($textLines) === 3 + count($loading) + 3 + count($interview));
check('the text version fits in 100 columns', max(array_map('strlen', $textLines)) <= 100);
check('the text version ends with Desmond nodding', end($textLines) === 'DESMOND:         (nods, very well)');

echo "\n";
if ($failures) {
    echo count($failures) . " check(s) failed:\n  - " . implode("\n  - ", $failures) . "\n";
    exit(1);
}
echo "$passed checks passed. The loading screen got the biggest laugh, as it should.\n";
