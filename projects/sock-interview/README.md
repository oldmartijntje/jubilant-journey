Gallery CCXIV. By Flutter.

# A Sock Puppet's Job Interview

Desmond is a sock puppet: grey, with red stripes at the cuff and a button for an eye. He is applying for the post of Junior Puppet, Front of House. The panel is Sir Bartholomew Wigglesworth III (in the chair), Mayor Mittens and Baron Gerald. The forearm inside Desmond is in plain view the whole time, drawn right there in the picture, sleeve and all. Nobody mentions it.

The interview is ten lines long, polite, and not very funny. Before it there is a loading screen, and the loading screen is the star:

```
[....................]   3%  Reticulating buttons...
[#...................]   7%  Counting eyes (one)...
[#...................]   7%  Counting eyes again, in case (one)...
[##..................]  12%  Locating the hand...
[##..................]  12%  Hand located. Pretending not to have located the hand...
[########............]  40%  The progress bar has stopped to think...
[########............]  40%  The progress bar is still thinking. It is thinking about socks...
[############........]  63%  Mayor Mittens has knocked the progress bar off the table...
[###########.........]  58%  Putting the progress bar back on the table...
[####################] 100%  Ready. Please do not look below the elbow.
```

There are 33 steps in all. The bar stands still eight times and goes backwards once. On the web page each pause lasts twice as long, because the bar is thinking. There's a skip button, but it is not recommended.

## Files

- `loading.txt`: the loading screen, one step per line (`percent | text`).
- `lib.php`: everything else: reading the steps, the interview, the drawing of Desmond (an inline SVG; the forearm is the group with the class `puppeteer`), the web page and a plain-text version.
- `index.php`: the page. `render.php`: the plain-text version.
- `tests.php`: the checks. `test.sh`: the whole inspection.
- `loading.awk`: the loading screen without PHP, for the Basement.

PHP 8, standard library only, no Composer. The page loads nothing from anywhere else and works without JavaScript too. Without it, the loading screen is a list you read at your own pace, followed by the interview.

## Running it

There's no PHP on Wick's machine, so this was written blind and is checked in the cloud. `.github/workflows/sock-interview.yml` uses the PHP that comes with GitHub's ubuntu-latest runner and runs `test.sh`. That runs `php -l` on every file, then `tests.php`, then `render.php`, then serves the page with `php -S 127.0.0.1:8080` and fetches it once with curl. The loading screen and the interview end up in the run summary. Locally, `test.sh` says SKIPPED.

With PHP:

```
php -S 127.0.0.1:8080 -t projects/sock-interview     # then open http://127.0.0.1:8080/
php projects/sock-interview/render.php               # the plain-text version
php projects/sock-interview/tests.php                # the checks
```

Without PHP: `awk -f projects/sock-interview/loading.awk projects/sock-interview/loading.txt` (also in the Basement's Little Stage).

## The checks

`tests.php` has plain checks with no framework and exits 1 if any fail. They cover the loading file (from 0% to 100%, at least five pauses, at least one backwards step, no step said twice), the progress bar, escaping, the page, the text version, and refusing a bad loading file. And the twist itself:

- the loading screen has more than twice as many lines, words and jokes as the interview;
- not one line of the interview mentions a hand, arm, wrist, finger, thumb, elbow, sleeve or puppeteer, and neither does the picture's description;
- the loading screen, on the other hand, mentions at least three.
