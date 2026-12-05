" vim-bloop: a semicolon-eating gremlin lives in your Vim.
" The real work is in autoload/bloop.vim, so this costs nothing until you call him.
if exists('g:loaded_bloop') || &compatible
  finish
endif
let g:loaded_bloop = 1

command! -bar          Bloop       call bloop#toggle()
command! -bar -range=% -bang BloopFeed call bloop#feed(<line1>, <line2>, <bang>0)
command! -bar          BloopMood   call bloop#say_mood()
command! -bar          BloopReview call bloop#say_review()
command! -bar          BloopKale   call bloop#kale()
command! -bar -count=40 BloopBonk  call bloop#bonk(<count>)

" No default mappings. Map these yourself if you like, e.g.
"   nmap <Leader>bf <Plug>(bloop-feed)
nnoremap <silent> <Plug>(bloop-feed)   :<C-U>BloopFeed<CR>
nnoremap <silent> <Plug>(bloop-frenzy) :<C-U>BloopFeed!<CR>
nnoremap <silent> <Plug>(bloop-den)    :<C-U>Bloop<CR>
nnoremap <silent> <Plug>(bloop-bonk)   :<C-U>BloopBonk<CR>
