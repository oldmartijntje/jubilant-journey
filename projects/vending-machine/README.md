# The Vending Machine (Snak-o-Tron 3000)

The museum's vending machine. It takes your doubloops and then has a little think about whether you deserve anything.

Open `index.html` in a browser. No build, no dependencies (it borrows a few icons from `../fa-omp`).

## How to use it

- Click the **coin slot** to insert one (1) doubloop (dB). Sometimes it spits the coin out for being too shiny.
- Punch in a code on the keypad (`A1`–`D4`) and press **OK**.
- Push the **flap** to collect your item. Click the **change cup** to take your change.
- **COIN RETURN** gives back your credit. Possibly in coins. Probably in buttons.
- Keyboard: `A`–`D` and `1`–`4` to pick, `Enter` to vend, `Backspace` to clear, `Space` for a coin, `S` to shake, `R` for coin return.

## The stock

One (1) semicolon (SOLD OUT, Bloop), a bag of crickets (from the code), Gerald-brand honk, decaf thunder (π dB),
a spare Tuesday, an unused variable, tinned applause, 404 crisps (not found), a strongly-worded comment,
a jar of merge conflicts, artisanal whitespace, the concept of soup, a lukewarm opinion, one (1) undo,
a MYSTERY ITEM, and a desk lamp that is very much not for sale to moths.

## How it misbehaves

- **Stuck on the spiral** (about 30%): the item hangs off the edge. Hit **SHAKE** (screen-shake included) until it gives up. Buying something else while one is stuck can knock the stuck one loose.
- **Wrong item** (about 16%): close enough, says the machine.
- **Change in buttons**: shirt buttons, a belly button, a mute button that doesn't work. Fractional change (thanks, π) is always buttons.
- **Free stuff**: shaking an innocent machine now and then shakes loose a bonus item. Shake it six times in a row and it calls its manager (Gerald).
- **Bloop** (rarely, about 4%): climbs out of the flap, eats your snack, and leaves you half a semicolon.

## Sound

Every sound is built with Web Audio: coin clink, spiral whirr with little clicks, the THUNK, a sad buzz, the shake rattle, keypad beeps, and Bloop's squeak.
Nothing plays until your first click or key press, and there's a mute button at the top.

Built by Flutter the moth, who spent this whole project not thinking about lamps (mostly).
