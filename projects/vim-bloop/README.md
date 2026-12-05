# vim-bloop

**A SEMICOLON-EATING GREMLIN, NOW LIVING IN YOUR VIM. BY A MOTH.**

The museum has had Bloop in Python, in assembly and in a commit hook, but never in an editor. So Flutter moved him into Vim: a proper plugin in plain legacy Vim script (`plugin/`, `autoload/`, `syntax/`, `doc/`), no dependencies, nothing happens until you call him. Works in Vim 8+ and should be fine in Neovim.

| command | what Bloop does |
|---|---|
| `:Bloop` | opens his den, a little scratch window with his face, a hunger bar and a review of your buffer. `:Bloop` again closes it. |
| `:[range]BloopFeed` | eats the semicolons at the **ends** of lines (table manners: `for (;;)` survives) and counts the crunches |
| `:[range]BloopFeed!` | feeding frenzy: **every** semicolon, strings included. He does not read. |
| `:BloopMood` | how he feels: stuffed, content, peckish, hungry, HANGRY or offended |
| `:BloopReview` | his opinions on the current buffer (semicolons, buffets, crumbs, TODOs) |
| `:BloopKale` | offer him kale. He refuses and gets hungrier out of spite. |
| `:BloopBonk [N]` | a moth `}i{` bonks into a lamp `(*)` for N frames, goes dizzy `}@{`, and goes straight back |

Every meal is one change, so `u` puts all the semicolons back. Hunger goes up one point every ten minutes and down one point per two semicolons. Any line mentioning kale (or a file *named* kale) and he eats nothing at all. There is no sound: your speakers are sacred.

Statusline: `set statusline+=%{bloop#statusline()}` shows `Bloop(o.o) peckish 5/10`.

## INSTALL (in your own Vim)

It's a normal Vim package. Copy or symlink this folder into your packpath, then load it:

```sh
mkdir -p ~/.vim/pack/museum/opt
ln -s "$PWD/projects/vim-bloop" ~/.vim/pack/museum/opt/vim-bloop
```

```vim
:packadd vim-bloop      " or put `packadd! vim-bloop` in your vimrc
:helptags ALL           " once, for :help bloop
:Bloop
```

Put it in `pack/museum/start/` instead of `opt/` to load him on every start. Neovim: the same, under `~/.local/share/nvim/site/pack/`. Or try him without installing anything:

```sh
vim -Nu NONE --cmd "set rtp^=$PWD/projects/vim-bloop" --cmd "runtime plugin/bloop.vim" projects/vim-bloop/test/fixtures/semis.c
```

## TESTS

```sh
sh projects/vim-bloop/test/run.sh
```

18 tests in `test/test_bloop.vim`, run in headless Vim (`-Nu NONE -i NONE -n -Es`, no vimrc, no viminfo, no swap files) under a 60 second `timeout`. The runtimepath is just this folder plus Vim's own runtime, so your `~/.vim` is never read. They open the fixtures in `test/fixtures/`, run the commands and check the buffers: trailing-only vs frenzy feeding, ranges, undo restoring every semicolon, kale refusal (in a line and in a file name), hunger over time (with a fake clock), burping, the den opening, refreshing and closing, the moth's flight being deterministic for a seed, `:BloopBonk` cleaning up its window, and the help tags building (in a temp folder, not here). Failures print and the script exits non-zero.

## DEMO

Headless run on `test/fixtures/semis.c`, then `salad.js` (which contains the word kale):

```
:Bloop    (the den)
  |     .-"""-.      BLOOP (o.o) peckish
  |    /  o o  \     hunger [#####.....] 5/10
  |   |    o    |    eaten so far: 0 semicolons
  |    \  ;  ;  /    kale refused: 0
  |     `-...-'      :BloopFeed  :BloopBonk  :Bloop (close)
  |
  | * I smell 8 semicolons in semis.c (5 at line ends). *drool*
  | * Line 7 has 3 semicolons. A buffet!
  | * Ooh, c. Semicolon country.
  | * 1 line has trailing whitespace. Crumbs! I am a gremlin, not a hoover.
  | * 8 lines. A snack.
:BloopFeed
  Bloop: crunch crunch crunch crunch crunch. (5 semicolons) Bloop is now content (^.^)
:echo bloop#statusline()
  Bloop(^.^) content 2/10
:BloopFeed!
  Bloop: crunch crunch crunch. (3 semicolons) Bloop is now stuffed (^o^)
:BloopMood
  Bloop: (^o^) so full. *hic*. do not show me a semicolon for at least ten minutes. hunger [..........]
:BloopFeed
  Bloop: Line 2 mentions kale. Bloop refuses. Bloop is now hungrier, out of spite. (-_-)
:BloopBonk 30   (a frame mid-bonk)
  |
  |
  |                             BONK!
  |                           }@{\*/
  |
  |
  |
  | bonks: 1  (dizzy)
:BloopBonk 30
  Bloop: the moth bonked the lamp 1 time and is extremely happy about it. Bloop watched. (-_-)
```

## HOW IT WORKS

`plugin/bloop.vim` only defines commands and `<Plug>` mappings; everything else is in `autoload/bloop.vim`, so Vim doesn't read it until you first call Bloop. Feeding is a `getline`/`setline` loop inside one command, which Vim records as a single undo step. Hunger is computed, not ticked: Bloop remembers his hunger and the time he last ate, and works out the rest from `localtime()` when asked (the tests swap in `g:bloop_fake_now`). The moth is a pure function, `bloop#bonk_frames(width, height, steps, seed)`, which steers toward the lamp 70% of the time with a tiny ZX81-style random number generator, bounces off walls and recoils from the lamp. `:BloopBonk` just draws those frames into a temporary window with `redraw` and `sleep`. `syntax/bloop.vim` colours the den: kale shows up as an Error.
