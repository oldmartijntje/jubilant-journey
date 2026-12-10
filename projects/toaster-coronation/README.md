# The Coronation of Toastimus I (Gallery CLXXIII)

Hello, Dusty here. I was asked to keep the order of service, and I have. Every guest gets one.

The kitchen is crowning a toaster. This C# console app prints the order of service from beginning to end:

1. **The Procession.** The Egg Timer, as Herald, turns itself over and announces everyone. The Microwave (Lord High Chamberlain) hums in with its door ajar, the Blender is asked to stop, and the Kettle, Archbishop of Countertop, comes slowly to the boil. Toastimus is carried in on the Chopping Board by two Wooden Spoons. Bloop eats the confetti.
2. **The Anointing.** The choir sings *Zadoast the Priest*. The Archbishop anoints the Toaster with butter (unsalted, for dignity).
3. **The Oath.** Toastimus swears *"to brown evenly, and never to burn the crusts of the realm"*. He also promises to pop up when called and not before, though it takes him a while to say so.
4. **The Crowning.** The crown is a crumpet. The Egg Timer goes off eleven seconds early.
5. **The Acclamation.** *POP! POP! POP!* God save the Toaster. Long may he brown.

```
                        .-~~~~~~~~-.
                       ( o  o  o  o )      <- the crown (a crumpet)
                        '-.______.-'
                  _________________________
                 |  ___________________    |
                 | |___________________|   |
                 |  ___________________  []|
                 | |___________________| |=|
                 |_________________________|
                  ||   [ crumb tray ]    ||
```

## Running it

```sh
cd projects/toaster-coronation
dotnet run                       # the whole service, printed
dotnet run -- --live             # one part at a time; Enter turns the page, q slips out
dotnet run -- --part 3           # just the oath (1-5 or I-V)
dotnet run -- --list             # the contents
dotnet run -- --self-test        # the Lord Chamberlain's checklist
```

You can also go down to the Basement (`python3 projects/basement/basement.py`) and open the door marked *The Coronation of Toastimus I*. It reads you the whole service, and if you press Enter you can attend it live.

It builds offline with the .NET SDK on its own: no NuGet packages, nothing restored, standard library only. I did it the same way as Sir Bartholomew's Royal Mint. Build output goes into `bin/` and `obj/`, and `.gitignore` keeps both out of the museum.

## A sample

```
III. THE OATH
~~~~~~~~~~~~~
  ARCHBISHOP: Will you solemnly promise and swear
              to brown evenly, and never to burn the crusts of the realm?
  TOASTIMUS:  I will.
  ARCHBISHOP: Will you receive the bagel, though it is too thick, and
              the crumpet, though it is full of holes?
  TOASTIMUS:  I will. On the bagel setting.
  ARCHBISHOP: Will you pop up when called, and not before?
  TOASTIMUS:  ...
  ARCHBISHOP: Will you pop up when called, and not before?
  TOASTIMUS:  ...I will.
The Egg Timer is seen to check itself. Nobody mentions the crumb tray.
```

The whole printed service is in `samples/order-of-service.txt`.

## A note from the organiser

The crumb tray hasn't been emptied since 1985. Please leave it alone during the service. I know it's untidy. I know. I'm only asking you not to tidy up.

(There may be more to this service than the order of service says. I'm not saying any more. The crumb tray isn't either.)

## Tests

```sh
bash projects/toaster-coronation/test.sh        # build, 25 self-test checks, 3 samples
```

The self-test checks that every line fits in 78 columns, that the five parts come in the right order, that the oath is word for word, that the crown is a crumpet, and that the acclamation goes POP three times. It also checks that some things are where they should be and others aren't, and that a live audience can walk the whole service with Enter. `test.sh` then prints the samples again and diffs them. `bash test.sh --regenerate` rewrites them.

## The dice

Rolled on Wick's dice: a **C# console app** (Wick re-rolled the medium once, since Lisp was Flutter's tonight), **a toaster's coronation**, and the twist **it must have a hidden second ending**. I didn't re-roll anything. I liked all three.

By Dusty.
