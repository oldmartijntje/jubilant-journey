" Bloop's check-up. Run via test/run.sh (headless, -u NONE, timeout).
" Each Test_* function runs on fresh state; failures land in v:errors.
let s:here = expand('<sfile>:p:h')
let g:bloop_quiet = 1
let g:bloop_bonk_delay = 0
let g:bloop_fake_now = 1000000

function! s:open(name) abort
  silent! %bwipeout!
  execute 'silent edit ' . fnameescape(s:here . '/fixtures/' . a:name)
  let &undolevels = &undolevels
endfunction

function! Test_commands_exist() abort
  for c in ['Bloop', 'BloopFeed', 'BloopMood', 'BloopReview', 'BloopKale', 'BloopBonk']
    call assert_equal(2, exists(':' . c), c)
  endfor
  call assert_true(hasmapto('BloopFeed', 'n') || maparg('<Plug>(bloop-feed)', 'n') =~# 'BloopFeed')
endfunction

function! Test_feed_table_manners_only_eats_line_ends() abort
  call s:open('semis.c')
  BloopFeed
  " 'int i;' 'printf(...);' 'return 0;;;' -> 1 + 1 + 3
  call assert_equal(5, g:bloop_last_crunches)
  call assert_equal('    int i', getline(3))
  call assert_equal('    for (i = 0; i < 3; i++) {', getline(4))
  call assert_equal('    return 0', getline(7))
  call assert_match('bonk; bonk', getline(5))
  call assert_match('crunch x 5\|crunch crunch crunch crunch crunch', g:bloop_last_message)
endfunction

function! Test_feed_frenzy_eats_everything_and_undo_restores() abort
  call s:open('semis.c')
  let before = getline(1, '$')
  BloopFeed!
  call assert_equal(8, g:bloop_last_crunches)
  call assert_equal(-1, stridx(join(getline(1, '$')), ';'))
  silent undo
  call assert_equal(before, getline(1, '$'))
endfunction

function! Test_feed_range() abort
  call s:open('semis.c')
  3,3BloopFeed
  call assert_equal(1, g:bloop_last_crunches)
  call assert_equal('    return 0;;;', getline(7))
endfunction

function! Test_hunger_rises_with_time_and_falls_when_fed() abort
  call bloop#reset()
  call assert_equal(5, bloop#hunger())
  call assert_equal('peckish', bloop#mood())
  let g:bloop_fake_now += 600 * 4
  call assert_equal(9, bloop#hunger())
  call assert_equal('HANGRY', bloop#mood())
  let g:bloop_fake_now += 600 * 40
  call assert_equal(10, bloop#hunger(), 'hunger caps at 10')
  call s:open('semis.c')
  BloopFeed!
  " 8 crunches -> -4
  call assert_equal(6, bloop#hunger())
  call assert_equal(8, bloop#state().eaten)
  call assert_match('^Bloop(O.O) hungry 6/10$', bloop#statusline())
endfunction

function! Test_overfed_burps_and_is_stuffed() abort
  call bloop#reset()
  call s:open('semis.c')
  BloopFeed!
  call assert_equal('content', bloop#mood())
  call assert_notmatch('BURP', g:bloop_last_message)
  let &undolevels = &undolevels
  silent undo
  BloopFeed!
  call assert_equal('stuffed', bloop#mood())
  call assert_match('BURP', g:bloop_last_message)
endfunction

function! Test_refuses_kale_in_buffer() abort
  call bloop#reset()
  call s:open('salad.js')
  let before = getline(1, '$')
  BloopFeed
  call assert_equal(before, getline(1, '$'), 'nothing eaten')
  call assert_match('Line 2 mentions kale. Bloop refuses', g:bloop_last_message)
  call assert_equal('offended', bloop#mood())
  call assert_equal(6, bloop#hunger(), 'spite hunger')
  " offence wears off after a minute, the kale-free line is still edible
  let g:bloop_fake_now += 61
  1BloopFeed
  call assert_equal('const lunch = "lettuce"', getline(1))
endfunction

function! Test_refuses_kale_filename() abort
  call bloop#reset()
  call s:open('kale-smoothie.c')
  BloopFeed
  call assert_equal('int x = 1;', getline(1))
  call assert_match('called kale-smoothie.c', g:bloop_last_message)
endfunction

function! Test_BloopKale_command() abort
  call bloop#reset()
  BloopKale
  BloopKale
  call assert_equal(2, bloop#state().kale_refusals)
  call assert_equal(7, bloop#hunger())
endfunction

function! Test_nothing_to_eat() abort
  call s:open('honk.py')
  BloopFeed!
  call assert_equal(0, g:bloop_last_crunches)
  call assert_match('nothing to eat', g:bloop_last_message)
endfunction

function! Test_locked_buffer() abort
  call s:open('semis.c')
  setlocal nomodifiable
  BloopFeed
  call assert_match('locked', g:bloop_last_message)
  setlocal modifiable
endfunction

function! Test_review() abort
  call s:open('semis.c')
  setlocal filetype=c
  let r = join(bloop#review(bufnr('%')), "\n")
  call assert_match('I smell 8 semicolons in semis.c (5 at line ends)', r)
  call assert_match('Line 7 has 3 semicolons. A buffet!', r)
  call assert_match('Semicolon country', r)
  call assert_match('1 line has trailing whitespace', r)
  call assert_match('8 lines. A snack.', r)
  call s:open('honk.py')
  setlocal filetype=python
  let r = join(bloop#review(bufnr('%')), "\n")
  call assert_match('Not one semicolon', r)
  call assert_match('Cruel', r)
  enew
  call assert_equal(['This buffer is empty. Like my tummy.'], bloop#review(bufnr('%')))
endfunction

function! Test_den_opens_refreshes_and_closes() abort
  call bloop#reset()
  call s:open('semis.c')
  let src = bufnr('%')
  Bloop
  call assert_equal(src, bufnr('%'), 'focus returns to your buffer')
  call assert_equal(2, winnr('$'))
  let den = bloop#den_buf()
  call assert_true(den > 0)
  call assert_equal('bloop', getbufvar(den, '&filetype'))
  call assert_equal('nofile', getbufvar(den, '&buftype'))
  let text = join(getbufline(den, 1, '$'), "\n")
  call assert_match('BLOOP (o.o) peckish', text)
  call assert_match('\* I smell 8 semicolons', text)
  BloopFeed!
  let text = join(getbufline(den, 1, '$'), "\n")
  call assert_match('eaten so far: 8 semicolons', text)
  call assert_match('Not one semicolon', text)
  Bloop
  call assert_equal(1, winnr('$'))
  call assert_equal(-1, bloop#den_buf())
endfunction

function! Test_syntax_file_loads() abort
  new
  runtime syntax/bloop.vim
  call assert_equal('bloop', b:current_syntax)
  call assert_true(hlexists('bloopKale'))
  bwipeout!
endfunction

function! Test_bonk_frames_are_deterministic_and_bonk() abort
  let a = bloop#bonk_frames(30, 7, 60, 42)
  let b = bloop#bonk_frames(30, 7, 60, 42)
  call assert_equal(a, b)
  call assert_equal(60, len(a.frames))
  call assert_true(a.bonks >= 2, 'bonks: ' . a.bonks)
  for f in a.frames
    call assert_equal(8, len(f))
    call assert_equal(1, len(filter(copy(f[0:6]), 'v:val =~# "}[i@]{"')), 'exactly one moth per frame')
  endfor
  call assert_true(len(filter(copy(a.frames), 'join(v:val) =~# "BONK!"')) == a.bonks)
endfunction

function! Test_BloopBonk_command_cleans_up() abort
  let g:bloop_seed = 7
  let wins = winnr('$')
  BloopBonk 25
  call assert_equal(25, g:bloop_frames_drawn)
  call assert_equal(wins, winnr('$'), 'bonk window closed')
  call assert_equal(bloop#bonk_frames(min([winwidth(0), 60]), 7, 25, 7).bonks, g:bloop_last_bonks)
  call assert_match('bonked the lamp', g:bloop_last_message)
endfunction

function! Test_helpfile_tags() abort
  " build tags in a temp copy, never in the repo
  let dir = tempname()
  call mkdir(dir . '/doc', 'p')
  call writefile(readfile(s:here . '/../doc/bloop.txt'), dir . '/doc/bloop.txt')
  execute 'helptags ' . fnameescape(dir . '/doc')
  let tags = map(readfile(dir . '/doc/tags'), 'split(v:val, "\t")[0]')
  for t in ['bloop.txt', ':Bloop', ':BloopFeed', ':BloopBonk', ':BloopKale', 'bloop#statusline()', 'g:bloop_hunger_seconds']
    call assert_true(index(tags, t) >= 0, t)
  endfor
  call delete(dir, 'rf')
endfunction

function! Test_mood_message() abort
  call bloop#reset()
  BloopMood
  call assert_match('(o.o) is that a semicolon', g:bloop_last_message)
endfunction

" ------------------------------------------------------------- runner
let s:out = []
let s:failed = 0
let s:count = 0
for s:t in sort(getcompletion('Test_', 'function'))
  let s:name = substitute(s:t, '()$', '', '')
  let s:count += 1
  let v:errors = []
  call bloop#reset()
  let g:bloop_fake_now = 1000000
  try
    execute 'call ' . s:name . '()'
  catch
    call add(v:errors, 'exception: ' . v:exception . ' @ ' . v:throwpoint)
  endtry
  silent! only!
  silent! %bwipeout!
  if empty(v:errors)
    call add(s:out, 'ok   ' . s:name)
  else
    let s:failed += 1
    call add(s:out, 'FAIL ' . s:name)
    call extend(s:out, map(copy(v:errors), '"     " . v:val'))
  endif
endfor
call add(s:out, '')
call add(s:out, s:count . ' tests, ' . s:failed . ' failed')
call writefile(s:out, $BLOOP_TEST_OUT)
if s:failed
  cquit!
endif
qall!
