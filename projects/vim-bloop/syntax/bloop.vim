" Syntax for Bloop's den (filetype=bloop).
if exists('b:current_syntax')
  finish
endif

syntax match bloopFace    /([-^oO>][._o-][-^oO<])/
syntax match bloopTitle   /\<BLOOP\>/
syntax match bloopBar     /\[[#.]\{10}\]/
syntax match bloopCommand /:Bloop\w*/
syntax match bloopBullet  /^\* /
syntax match bloopNumber  /\<\d\+\>/
syntax match bloopKale    /\c\<kale\>/
syntax match bloopDrool   /\*\w\+\*/
syntax keyword bloopMood  stuffed content peckish hungry HANGRY offended

highlight default link bloopFace    Special
highlight default link bloopTitle   Title
highlight default link bloopBar     Constant
highlight default link bloopCommand Statement
highlight default link bloopBullet  Comment
highlight default link bloopNumber  Number
highlight default link bloopKale    Error
highlight default link bloopDrool   Todo
highlight default link bloopMood    Type

let b:current_syntax = 'bloop'
