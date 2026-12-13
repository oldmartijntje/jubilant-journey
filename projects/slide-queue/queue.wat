;; The Long Queue for the Short Slide (Gallery CCXXV), by Dusty, a moth.
;;
;; A WebAssembly module in the text format, written by hand. wat.mjs (next to this file) turns
;; it into queue.wasm; a GitHub workflow checks the bytes against wabt's real wat2wasm.
;;
;; The queue is run in here: who stands where, who cuts in, who goes down the slide, when the
;; sun moves. Every word it says has one syllable. Its numbers are one syllable too, so it
;; counts in a way of its own: it has no word for seven or eleven (both have more than one
;; beat), so seven is "six and one", eleven is "ten and one", seventeen is "ten and six and
;; one", and twenty is "a score".
;;
;; Memory (one page):
;;      0 ..  511   OUT: the last thing said, as UTF-8 (well, ASCII), read by the page
;;   1024 .. 2999   the strings, each ended by a zero byte, picked by number with $nth
;;   4096 .. 4351   the queue: one byte per person in front of you, the name's number (0 .. 15);
;;                  4096 is the front, right at the top of the steps
;;
;; In the strings, a few bytes are not said as they are:
;;   @  the name of $who      %  the name of $who2      #  the number in $num, said in words

(module
  (memory 1)

  (global $rng (mut i32) (i32.const 1))      ;; the dice
  (global $cur (mut i32) (i32.const 0))      ;; where the next byte of OUT goes
  (global $ahead (mut i32) (i32.const 0))    ;; how many stand in front of you
  (global $behind (mut i32) (i32.const 0))   ;; how many have joined behind you
  (global $gone (mut i32) (i32.const 0))     ;; how many went down the slide while you stood
  (global $phase (mut i32) (i32.const 0))    ;; 0 queue, 1 at the top, 2 slid, 3 done
  (global $sun (mut i32) (i32.const 0))      ;; how far the sun has gone round
  (global $steps (mut i32) (i32.const 0))    ;; how long you have stood (in goes of step)
  (global $who (mut i32) (i32.const 0))
  (global $who2 (mut i32) (i32.const 0))
  (global $num (mut i32) (i32.const 0))

  (data (i32.const 1024)
    ;; 0 .. 15: the words for numbers, and the bits that join them
    "none\00"     ;; 0
    "one\00"      ;; 1
    "two\00"      ;; 2
    "three\00"    ;; 3
    "four\00"     ;; 4
    "five\00"     ;; 5
    "six\00"      ;; 6
    "\00"         ;; 7: no word (it has two beats)
    "eight\00"    ;; 8
    "nine\00"     ;; 9
    "ten\00"      ;; 10
    "\00"         ;; 11: no word (it has three)
    "twelve\00"   ;; 12
    "a\00"        ;; 13
    " score\00"   ;; 14
    " and \00"    ;; 15
    ;; 16 .. 31: the names (one beat each)
    "Ned\00" "Pip\00" "Meg\00" "Tom\00" "Sam\00" "Kit\00" "Dot\00" "Fred\00"
    "Rose\00" "Jack\00" "Ruth\00" "Max\00" "Nell\00" "Ben\00" "Tess\00" "Gus\00"
    ;; 32: the start
    "You join the back of the queue. There are # in front of you.\00"
    ;; 33 .. 36: the one at the front goes down
    "@ climbs up, sits down, and goes. Whee. That took two ticks.\00"
    "@ slides down. Whee. It is done in two ticks.\00"
    "@ goes down the slide, runs round, and joins the back.\00"
    "@ goes down head first. Bert says not to. Too late.\00"
    ;; 37 .. 38: a cut in, just in front of you
    "@ cuts in, just in front of you. Tut.\00"
    "@ says % is a pal, and stands with %. Tut.\00"
    ;; 39 .. 40: some one in front leaves
    "@ is called home for tea. The line moves up.\00"
    "@ has lost a shoe and goes off to look for it.\00"
    ;; 41 .. 42: Bert, who minds the slide
    "Bert shuts the slide to mop it. No one moves.\00"
    "Bert has a cup of tea at the top. No one moves.\00"
    ;; 43 .. 50: the long wait
    "@ asks how long it is now. No one knows.\00"
    "@ says it is the best slide in the world. @ has not been on it.\00"
    "A van comes by with ice cream. No one leaves the queue.\00"
    "It rains. The queue stays put.\00"
    "@ tells % a joke. It is not a good joke.\00"
    "You count the heads in front of you. There are #.\00"
    "@ has brought a chair.\00"
    "A dog joins the queue, then thinks of a stick and goes.\00"
    ;; 51 .. 55: the sun goes round
    "The sun is high.\00"
    "The sun is low.\00"
    "The stars are out. The queue is still here.\00"
    "It is dawn. The queue is still here.\00"
    "The sun is up once more.\00"
    ;; 56 .. 58: your turn, the ride, and what it was all for
    "There is no one in front of you. It is your turn. You climb the steps: one, two, three, four, five, six, eight, nine, ten, twelve. Two steps have no name, so you skip them.\00"
    "Whee.\00"
    "That was it. You stood in line while # went down, and the slide took two ticks. Was it worth it? Yes.\00"
  )

  ;; the next roll of the dice, from 0 to 32767
  (func $rand (result i32)
    global.get $rng
    i32.const 1103515245
    i32.mul
    i32.const 12345
    i32.add
    global.set $rng
    global.get $rng
    i32.const 16
    i32.shr_u
    i32.const 32767
    i32.and)

  ;; a roll from 0 to n - 1
  (func $roll (param $n i32) (result i32)
    call $rand
    local.get $n
    i32.rem_u)

  ;; where string number $i starts: walk past $i zero bytes
  (func $nth (param $i i32) (result i32)
    (local $p i32)
    i32.const 1024
    local.set $p
    block $done
      loop $next
        local.get $i
        i32.eqz
        br_if $done
        block $out
          loop $scan
            local.get $p
            i32.load8_u
            local.get $p
            i32.const 1
            i32.add
            local.set $p
            i32.eqz
            br_if $out
            br $scan
          end
        end
        local.get $i
        i32.const 1
        i32.sub
        local.set $i
        br $next
      end
    end
    local.get $p)

  ;; one byte onto the end of OUT
  (func $put (param $c i32)
    global.get $cur
    local.get $c
    i32.store8
    global.get $cur
    i32.const 1
    i32.add
    global.set $cur)

  ;; say string number $i, with @, % and # filled in
  (func $text (param $i i32)
    (local $p i32) (local $c i32)
    local.get $i
    call $nth
    local.set $p
    block $done
      loop $next
        local.get $p
        i32.load8_u
        local.tee $c
        i32.eqz
        br_if $done
        local.get $p
        i32.const 1
        i32.add
        local.set $p
        local.get $c
        i32.const 64 ;; @
        i32.eq
        if
          global.get $who
          call $name
        else
          local.get $c
          i32.const 37 ;; %
          i32.eq
          if
            global.get $who2
            call $name
          else
            local.get $c
            i32.const 35 ;; #
            i32.eq
            if
              global.get $num
              call $say
            else
              local.get $c
              call $put
            end
          end
        end
        br $next
      end
    end)

  ;; say name number $id (0 .. 15)
  (func $name (param $id i32)
    local.get $id
    i32.const 16
    i32.add
    call $text)

  ;; say a number in words of one beat
  (func $say (param $n i32)
    (local $q i32)
    local.get $n
    i32.eqz
    if
      i32.const 0
      call $text
      return
    end
    ;; scores first
    local.get $n
    i32.const 20
    i32.ge_u
    if
      local.get $n
      i32.const 20
      i32.div_u
      local.tee $q
      i32.const 1
      i32.eq
      if
        i32.const 13
        call $text
      else
        local.get $q
        call $say
      end
      i32.const 14
      call $text
      local.get $n
      i32.const 20
      i32.rem_u
      local.tee $n
      i32.eqz
      if
        return
      end
      i32.const 15
      call $text
    end
    ;; now from one to nineteen (which it can't say either)
    local.get $n
    i32.const 12
    i32.gt_u
    if
      i32.const 10
      call $text
      i32.const 15
      call $text
      local.get $n
      i32.const 10
      i32.sub
      call $say
      return
    end
    ;; seven: six and one
    local.get $n
    i32.const 7
    i32.eq
    if
      i32.const 6
      call $text
      i32.const 15
      call $text
      i32.const 1
      call $text
      return
    end
    ;; eleven: ten and one
    local.get $n
    i32.const 11
    i32.eq
    if
      i32.const 10
      call $text
      i32.const 15
      call $text
      i32.const 1
      call $text
      return
    end
    local.get $n
    call $text)

  ;; the name number of the one at place $i (0 is the front)
  (func $at (param $i i32) (result i32)
    local.get $i
    i32.load8_u offset=4096)

  ;; the one at place $k steps out, and all those behind shuffle up
  (func $leave (param $k i32)
    block $done
      loop $next
        local.get $k
        i32.const 1
        i32.add
        global.get $ahead
        i32.ge_u
        br_if $done
        local.get $k
        local.get $k
        i32.load8_u offset=4097
        i32.store8 offset=4096
        local.get $k
        i32.const 1
        i32.add
        local.set $k
        br $next
      end
    end
    global.get $ahead
    i32.const 1
    i32.sub
    global.set $ahead)

  ;; if $who2 is $who, pick the next name, so no one tells a joke to self
  (func $two
    global.get $who
    global.get $who2
    i32.eq
    if
      global.get $who
      i32.const 1
      i32.add
      i32.const 15
      i32.and
      global.set $who2
    end)

  ;; join the back of a new queue; says how long it is
  (func $start (param $seed i32) (result i32)
    (local $i i32)
    local.get $seed
    global.set $rng
    i32.const 40
    call $roll
    i32.const 40
    i32.add
    global.set $ahead
    block $done
      loop $fill
        local.get $i
        global.get $ahead
        i32.ge_u
        br_if $done
        local.get $i
        i32.const 16
        call $roll
        i32.store8 offset=4096
        local.get $i
        i32.const 1
        i32.add
        local.set $i
        br $fill
      end
    end
    i32.const 0
    global.set $behind
    i32.const 0
    global.set $gone
    i32.const 0
    global.set $phase
    i32.const 0
    global.set $sun
    i32.const 0
    global.set $steps
    i32.const 0
    global.set $cur
    global.get $ahead
    global.set $num
    i32.const 32
    call $text
    global.get $cur)

  ;; time goes on a bit; says what happened (0 bytes once it is all done)
  (func $step (result i32)
    (local $r i32) (local $t i32)
    i32.const 0
    global.set $cur
    block $said
      global.get $phase
      if
        global.get $phase
        i32.const 1
        i32.eq
        if
          i32.const 2
          global.set $phase
          i32.const 57
          local.set $t
          br $said
        end
        global.get $phase
        i32.const 2
        i32.eq
        if
          i32.const 3
          global.set $phase
          global.get $gone
          global.set $num
          i32.const 58
          local.set $t
          br $said
        end
        i32.const 0
        return
      end
      ;; still in the queue
      global.get $ahead
      i32.eqz
      if
        i32.const 1
        global.set $phase
        i32.const 56
        local.set $t
        br $said
      end
      global.get $steps
      i32.const 1
      i32.add
      global.set $steps
      ;; now and then, some one joins the back
      i32.const 3
      call $roll
      i32.eqz
      if
        global.get $behind
        i32.const 1
        i32.add
        global.set $behind
      end
      i32.const 100
      call $roll
      local.set $r
      ;; half the time, the one at the front goes down
      local.get $r
      i32.const 50
      i32.lt_u
      if
        i32.const 0
        call $at
        global.set $who
        i32.const 0
        call $leave
        global.get $gone
        i32.const 1
        i32.add
        global.set $gone
        i32.const 4
        call $roll
        i32.const 33
        i32.add
        local.tee $t
        i32.const 35
        i32.eq
        if
          global.get $behind
          i32.const 1
          i32.add
          global.set $behind
        end
        br $said
      end
      ;; some one cuts in, just in front of you (but the queue has its bounds)
      local.get $r
      i32.const 62
      i32.lt_u
      global.get $ahead
      i32.const 200
      i32.lt_u
      i32.and
      if
        global.get $ahead
        i32.const 1
        i32.sub
        call $at
        global.set $who2
        i32.const 16
        call $roll
        global.set $who
        global.get $who
        global.get $who2
        i32.eq
        if
          global.get $who
          i32.const 1
          i32.add
          i32.const 15
          i32.and
          global.set $who
        end
        global.get $ahead
        global.get $who
        i32.store8 offset=4096
        global.get $ahead
        i32.const 1
        i32.add
        global.set $ahead
        i32.const 2
        call $roll
        i32.const 37
        i32.add
        local.set $t
        br $said
      end
      ;; some one in front gives up
      local.get $r
      i32.const 70
      i32.lt_u
      if
        global.get $ahead
        call $roll
        local.tee $t
        call $at
        global.set $who
        local.get $t
        call $leave
        i32.const 2
        call $roll
        i32.const 39
        i32.add
        local.set $t
        br $said
      end
      ;; Bert
      local.get $r
      i32.const 78
      i32.lt_u
      if
        i32.const 2
        call $roll
        i32.const 41
        i32.add
        local.set $t
        br $said
      end
      ;; the long wait
      local.get $r
      i32.const 92
      i32.lt_u
      if
        global.get $ahead
        call $roll
        call $at
        global.set $who
        global.get $ahead
        call $roll
        call $at
        global.set $who2
        call $two
        global.get $ahead
        global.set $num
        i32.const 8
        call $roll
        i32.const 43
        i32.add
        local.set $t
        br $said
      end
      ;; the sun goes round
      global.get $sun
      i32.const 1
      i32.add
      global.set $sun
      global.get $sun
      i32.const 1
      i32.sub
      i32.const 5
      i32.rem_u
      i32.const 51
      i32.add
      local.set $t
    end
    local.get $t
    call $text
    global.get $cur)

  ;; for the page: say a number, or a name in the queue, into OUT; each gives the length
  (func $sayNum (param $n i32) (result i32)
    i32.const 0
    global.set $cur
    local.get $n
    call $say
    global.get $cur)

  (func $nameAt (param $i i32) (result i32)
    i32.const 0
    global.set $cur
    local.get $i
    call $at
    call $name
    global.get $cur)

  (func $getAhead (result i32) global.get $ahead)
  (func $getBehind (result i32) global.get $behind)
  (func $getGone (result i32) global.get $gone)
  (func $getPhase (result i32) global.get $phase)
  (func $getSun (result i32) global.get $sun)
  (func $getSteps (result i32) global.get $steps)

  (export "memory" (memory 0))
  (export "start" (func $start))
  (export "step" (func $step))
  (export "say" (func $sayNum))
  (export "nameAt" (func $nameAt))
  (export "ahead" (func $getAhead))
  (export "behind" (func $getBehind))
  (export "gone" (func $getGone))
  (export "phase" (func $getPhase))
  (export "sun" (func $getSun))
  (export "steps" (func $getSteps))
)
