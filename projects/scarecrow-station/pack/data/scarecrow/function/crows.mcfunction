# /function scarecrow:crows  -  the roll call of the anemometer, from the last reading.
tellraw @a ["",{"text":"The anemometer (seven crows), as of the last reading:","color":"gold"}]
execute if score #perched station matches 1.. run tellraw @a ["",{"text":"  1. Inkwell, senior crow. On the left arm.","color":"white"}]
execute if score #perched station matches 2.. run tellraw @a ["",{"text":"  2. Soot. On the left arm, next to Inkwell, as always.","color":"white"}]
execute if score #perched station matches 3.. run tellraw @a ["",{"text":"  3. Mrs Pocket. On the hat.","color":"white"}]
execute if score #perched station matches 4.. run tellraw @a ["",{"text":"  4. Professor Caw. On the right arm, taking notes.","color":"white"}]
execute if score #perched station matches 5.. run tellraw @a ["",{"text":"  5. Bramble. On the right arm, upside down.","color":"white"}]
execute if score #perched station matches 6.. run tellraw @a ["",{"text":"  6. Dot. On the right hand.","color":"white"}]
execute if score #perched station matches 7 run tellraw @a ["",{"text":"  7. Little Ned, the youngest. First to go in any breeze, so if he is here it is calm.","color":"white"}]
execute if score #perched station matches 0 run tellraw @a ["",{"text":"  Nobody. The arms are empty. A goose has applied to be the anemometer. The application is refused.","color":"white"}]
function scarecrow:sponsor
