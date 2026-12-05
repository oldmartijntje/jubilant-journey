" autoload/bloop.vim - Bloop's insides. Legacy Vim script, so Neovim can keep him too.
let s:save_cpo = &cpo
set cpo&vim

" ---------------------------------------------------------------- clock + state
" g:bloop_fake_now lets the tests travel in time. Bloop does not know.
function! s:now() abort
  return get(g:, 'bloop_fake_now', localtime())
endfunction

function! s:rate() abort
  " seconds per point of hunger
  return max([1, get(g:, 'bloop_hunger_seconds', 600)])
endfunction

" hunger at the moment of last_fed, and the clock then. 0 = stuffed, 10 = HANGRY.
let s:state = {'hunger': 5, 'since': s:now(), 'eaten': 0, 'kale_at': -1, 'kale_refusals': 0, 'meals': 0}

function! bloop#reset() abort
  let s:state = {'hunger': 5, 'since': s:now(), 'eaten': 0, 'kale_at': -1, 'kale_refusals': 0, 'meals': 0}
endfunction

function! bloop#state() abort
  return extend(copy(s:state), {'hunger_now': bloop#hunger(), 'mood': bloop#mood()})
endfunction

function! bloop#hunger() abort
  let h = s:state.hunger + (s:now() - s:state.since) / s:rate()
  return min([10, max([0, h])])
endfunction

function! s:set_hunger(h) abort
  let s:state.hunger = min([10, max([0, a:h])])
  let s:state.since = s:now()
endfunction

" [name, eyes, mouth, face]
let s:moods = [
      \ ['stuffed', '^ ^', '\_/', '(^o^)'],
      \ ['content', '^ ^', '---', '(^.^)'],
      \ ['peckish', 'o o', ' o ', '(o.o)'],
      \ ['hungry',  'O O', '~~~', '(O.O)'],
      \ ['HANGRY',  '> <', 'VVV', '(>.<)'],
      \ ['offended', '- -', '___', '(-_-)'],
      \ ]

function! s:mood_entry() abort
  if s:state.kale_at >= 0 && s:now() - s:state.kale_at < 60
    return s:moods[5]
  endif
  let h = bloop#hunger()
  return s:moods[h == 0 ? 0 : h <= 2 ? 1 : h <= 5 ? 2 : h <= 8 ? 3 : 4]
endfunction

function! bloop#mood() abort
  return s:mood_entry()[0]
endfunction

function! bloop#face() abort
  return s:mood_entry()[3]
endfunction

" For your statusline:  set statusline+=%{bloop#statusline()}
function! bloop#statusline() abort
  return 'Bloop' . bloop#face() . ' ' . bloop#mood() . ' ' . bloop#hunger() . '/10'
endfunction

function! s:bar() abort
  let h = bloop#hunger()
  return '[' . repeat('#', h) . repeat('.', 10 - h) . ']'
endfunction

" ---------------------------------------------------------------- talking
function! s:say(msg) abort
  let g:bloop_last_message = a:msg
  if !get(g:, 'bloop_quiet', 0)
    echohl WarningMsg | echomsg 'Bloop: ' . a:msg | echohl None
  endif
endfunction

function! bloop#say_mood() abort
  let lines = {
        \ 'stuffed': 'so full. *hic*. do not show me a semicolon for at least ten minutes.',
        \ 'content': 'mm. that was nice. I would not say no to a little ; though.',
        \ 'peckish': 'is that a semicolon I smell? no? shame.',
        \ 'hungry':  'FEED ME. :BloopFeed. please. I have been so good.',
        \ 'HANGRY':  'I WILL EAT YOUR COMMAS. (I will not. I will sulk. but LOUDLY.)',
        \ 'offended': 'you offered me kale. I am not speaking to you. (this is me speaking to you.)',
        \ }
  call s:say(bloop#face() . ' ' . lines[bloop#mood()] . ' hunger ' . s:bar())
endfunction

" ---------------------------------------------------------------- kale
function! s:kale_line(l1, l2) abort
  if expand('%:t') =~? 'kale'
    return -1
  endif
  let i = a:l1
  for l in getline(a:l1, a:l2)
    if l =~? 'kale'
      return i
    endif
    let i += 1
  endfor
  return 0
endfunction

function! s:refuse(where) abort
  let s:state.kale_at = s:now()
  let s:state.kale_refusals += 1
  call s:set_hunger(bloop#hunger() + 1)
  call s:say(a:where . '. Bloop refuses. Bloop is now hungrier, out of spite. ' . bloop#face())
  call s:den_refresh()
  return 0
endfunction

function! bloop#kale() abort
  return s:refuse('You offered Bloop kale')
endfunction

" ---------------------------------------------------------------- feeding
" Default: table manners, only semicolons at the end of a line (for (;;) is safe).
" With !: feeding frenzy, every semicolon in the range, strings and all. He does not read.
" One command = one undo step, so `u` puts every crunch back.
function! bloop#feed(l1, l2, frenzy) abort
  if !&modifiable || &readonly
    call s:say('I cannot reach, this buffer is locked. ' . bloop#face())
    return 0
  endif
  let k = s:kale_line(a:l1, a:l2)
  if k == -1
    return s:refuse('This file is called ' . expand('%:t'))
  elseif k > 0
    return s:refuse('Line ' . k . ' mentions kale')
  endif
  let crunches = 0
  let lnum = a:l1
  for l in getline(a:l1, a:l2)
    if a:frenzy
      let n = count(l, ';')
      let new = substitute(l, ';', '', 'g')
    else
      let n = strlen(matchstr(l, ';\+\ze\s*$'))
      let new = substitute(l, ';\+\ze\s*$', '', '')
    endif
    if n > 0
      call setline(lnum, new)
      let crunches += n
    endif
    let lnum += 1
  endfor
  let g:bloop_last_crunches = crunches
  if crunches == 0
    call s:say('nothing to eat here. ' . bloop#face() . ' (try :BloopFeed! if you are feeling brave)')
    return 0
  endif
  let before = bloop#hunger()
  let s:state.eaten += crunches
  let s:state.meals += 1
  call s:set_hunger(before - (crunches + 1) / 2)
  let noise = crunches <= 6 ? join(repeat(['crunch'], crunches), ' ') : 'crunch x ' . crunches
  let extra = before - (crunches + 1) / 2 < -1 ? ' *BURP*' : ''
  call s:say(noise . '.' . extra . ' (' . crunches . (crunches == 1 ? ' semicolon' : ' semicolons')
        \ . ') Bloop is now ' . bloop#mood() . ' ' . bloop#face())
  call s:den_refresh()
  return crunches
endfunction

" ---------------------------------------------------------------- reviewing a buffer
function! bloop#review(buf) abort
  let lines = getbufline(a:buf, 1, '$')
  let name = bufname(a:buf) ==# '' ? '[No Name]' : fnamemodify(bufname(a:buf), ':t')
  let ft = getbufvar(a:buf, '&filetype')
  let out = []
  if lines == [''] || empty(lines)
    return ['This buffer is empty. Like my tummy.']
  endif
  let total = 0 | let trailing = 0 | let todo = 0 | let crumbs = 0
  let best = [0, 0] | let kale = 0
  let i = 1
  for l in lines
    let n = count(l, ';')
    let total += n
    let trailing += strlen(matchstr(l, ';\+\ze\s*$'))
    if n > best[1] | let best = [i, n] | endif
    if l =~# 'TODO\|FIXME' | let todo += 1 | endif
    if l =~# '\s\+$' | let crumbs += 1 | endif
    if !kale && l =~? 'kale' | let kale = i | endif
    let i += 1
  endfor
  if name =~? 'kale'
    call add(out, name . '? I am not even opening that.')
  endif
  if total == 0
    call add(out, 'Not one semicolon in ' . name . '. I respect it, but I am starving.')
  else
    call add(out, 'I smell ' . total . (total == 1 ? ' semicolon' : ' semicolons') . ' in ' . name
          \ . ' (' . trailing . ' at line ends). *drool*')
  endif
  if best[1] >= 3
    call add(out, 'Line ' . best[0] . ' has ' . best[1] . ' semicolons. A buffet!')
  endif
  if ft ==# 'python'
    call add(out, 'Python. Famously semicolon-free. Cruel.')
  elseif ft =~# '^\(c\|cpp\|java\|javascript\|typescript\|rust\|php\|cs\|go\)$'
    call add(out, 'Ooh, ' . ft . '. Semicolon country.')
  endif
  if kale
    call add(out, 'Line ' . kale . ' mentions kale. I am not going near line ' . kale . '.')
  endif
  if todo
    call add(out, todo . ' TODO' . (todo == 1 ? '' : 's') . '. Add one more: TODO feed Bloop.')
  endif
  if crumbs
    call add(out, crumbs . (crumbs == 1 ? ' line has' : ' lines have') . ' trailing whitespace. Crumbs! I am a gremlin, not a hoover.')
  endif
  let n = len(lines)
  call add(out, n . (n == 1 ? ' line' : ' lines') . '. ' . (n < 20 ? 'A snack.' : n < 300 ? 'A decent meal.' : 'A banquet. I need a nap.'))
  if getbufvar(a:buf, '&modified')
    call add(out, 'You have not saved. Bold.')
  endif
  return out
endfunction

function! bloop#say_review() abort
  for l in bloop#review(bufnr('%'))
    echomsg 'Bloop: ' . l
  endfor
endfunction

" ---------------------------------------------------------------- the den (scratch window)
let s:den = -1
let s:den_src = -1

function! bloop#den_buf() abort
  return bufexists(s:den) ? s:den : -1
endfunction

function! bloop#den_lines() abort
  let e = s:mood_entry()
  let art = [
        \ '    .-"""-.    ',
        \ '   /  ' . e[1] . '  \   ',
        \ '  |   ' . e[2] . '   |  ',
        \ '   \  ;  ;  /  ',
        \ "    `-...-'    ",
        \ ]
  let side = [
        \ 'BLOOP ' . e[3] . ' ' . e[0],
        \ 'hunger ' . s:bar() . ' ' . bloop#hunger() . '/10',
        \ 'eaten so far: ' . s:state.eaten . ' semicolons',
        \ 'kale refused: ' . s:state.kale_refusals,
        \ ':BloopFeed  :BloopBonk  :Bloop (close)',
        \ ]
  let out = map(range(len(art)), 'art[v:val] . "  " . side[v:val]')
  call add(out, '')
  let src = bufexists(s:den_src) ? s:den_src : bufnr('#')
  if src > 0 && src != s:den
    call extend(out, map(bloop#review(src), '"* " . v:val'))
  endif
  return out
endfunction

function! s:den_refresh() abort
  let b = bloop#den_buf()
  if b < 0 | return | endif
  if bufnr('%') != b && getbufvar(bufnr('%'), '&buftype') ==# ''
    let s:den_src = bufnr('%')
  endif
  call setbufvar(b, '&modifiable', 1)
  silent call deletebufline(b, 1, '$')
  call setbufline(b, 1, bloop#den_lines())
  call setbufvar(b, '&modifiable', 0)
endfunction

function! bloop#refresh() abort
  call s:den_refresh()
endfunction

function! bloop#toggle() abort
  let b = bloop#den_buf()
  if b > 0
    execute 'bwipeout! ' . b
    let s:den = -1
    augroup bloop_den | autocmd! | augroup END
    return
  endif
  let s:den_src = bufnr('%')
  execute get(g:, 'bloop_window', 'botright 12new')
  setlocal buftype=nofile bufhidden=wipe noswapfile nobuflisted nonumber norelativenumber nolist nowrap winfixheight
  silent! file bloop://den
  let s:den = bufnr('%')
  setlocal filetype=bloop
  call s:den_refresh()
  wincmd p
  augroup bloop_den
    autocmd!
    autocmd BufWritePost,BufEnter * if &buftype ==# '' | call bloop#refresh() | endif
  augroup END
endfunction

" ---------------------------------------------------------------- the moth
function! s:rand(seed) abort
  let s = (a:seed * 75 + 74) % 65537
  return [s, s % 100]
endfunction

function! s:splice(row, col, text) abort
  return strpart(a:row, 0, a:col) . a:text . strpart(a:row, a:col + strlen(a:text))
endfunction

" Pure function: frames of a moth ('}i{') flying at a lamp ('(*)') and bonking into it.
" Returns {'frames': [[row, ...], ...], 'bonks': N}. Deterministic for a given seed.
function! bloop#bonk_frames(width, height, steps, seed) abort
  let w = max([a:width, 12]) | let h = max([a:height, 5])
  let lx = w / 2 - 1 | let ly = h / 2
  let x = 0 | let y = 0 | let dx = 1 | let dy = 1
  let seed = a:seed | let bonks = 0 | let dizzy = 0 | let frames = []
  for step in range(a:steps)
    let [seed, r] = s:rand(seed)
    if dizzy == 0 && r < 70
      let dx = lx > x ? 1 : lx < x ? -1 : dx
      let dy = ly > y ? 1 : ly < y ? -1 : 0
    elseif r >= 90
      let dy = r % 3 - 1
    endif
    let nx = x + dx | let ny = y + dy
    if nx < 0 || nx > w - 3 | let dx = -dx | let nx = x + dx | endif
    if ny < 0 || ny > h - 1 | let dy = -dy | let ny = y + dy | endif
    let hit = ny == ly && nx + 2 >= lx && nx <= lx + 2
    if hit
      let bonks += 1
      let dx = -dx
      let dy = dy == 0 ? (r % 2 ? 1 : -1) : -dy
      let dizzy = 3
    else
      let x = nx | let y = ny
      let dizzy = max([0, dizzy - 1])
    endif
    let rows = repeat([repeat(' ', w)], h)
    let rows[ly] = s:splice(rows[ly], lx, hit ? '\*/' : '(*)')
    if hit
      let by = ly > 0 ? ly - 1 : ly + 1
      let rows[by] = s:splice(rows[by], max([0, lx - 1]), 'BONK!')
    endif
    let rows[y] = s:splice(rows[y], x, dizzy ? '}@{' : '}i{')
    call add(rows, 'bonks: ' . bonks . (dizzy ? '  (dizzy)' : ''))
    call add(frames, rows)
  endfor
  return {'frames': frames, 'bonks': bonks}
endfunction

function! bloop#bonk(steps) abort
  let steps = a:steps > 0 ? a:steps : 40
  let w = min([winwidth(0), 60])
  let res = bloop#bonk_frames(w, 7, steps, get(g:, 'bloop_seed', localtime() % 65537))
  let delay = get(g:, 'bloop_bonk_delay', 70)
  botright 8new
  setlocal buftype=nofile bufhidden=wipe noswapfile nobuflisted nonumber norelativenumber nolist nowrap
  silent! file bloop://bonk
  let g:bloop_frames_drawn = 0
  for f in res.frames
    silent %delete _
    call setline(1, f)
    let g:bloop_frames_drawn += 1
    redraw
    if delay > 0
      execute 'sleep ' . delay . 'm'
    endif
  endfor
  bwipeout!
  let g:bloop_last_bonks = res.bonks
  call s:say('the moth bonked the lamp ' . res.bonks . (res.bonks == 1 ? ' time' : ' times')
        \ . ' and is extremely happy about it. Bloop watched. ' . bloop#face())
  return res.bonks
endfunction

let &cpo = s:save_cpo
unlet s:save_cpo
