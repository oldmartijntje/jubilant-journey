# The time of the reading, from the daytime clock (0 is sunrise, 24000 is the next one).
execute if score #time station matches 0..5999 run tellraw @a ["",{"text":"Morning reading, taken at first light by a scarecrow who has been up all night anyway.","color":"aqua"}]
execute if score #time station matches 6000..11999 run tellraw @a ["",{"text":"Afternoon reading, taken with the sun directly overhead and the hat at a jaunty angle.","color":"aqua"}]
execute if score #time station matches 12000..17999 run tellraw @a ["",{"text":"Evening reading, taken by the last of the light. The crows are getting sleepy.","color":"aqua"}]
execute if score #time station matches 18000.. run tellraw @a ["",{"text":"Night reading, taken by moonlight. A moth is circling the lantern. It is not part of the station.","color":"aqua"}]
