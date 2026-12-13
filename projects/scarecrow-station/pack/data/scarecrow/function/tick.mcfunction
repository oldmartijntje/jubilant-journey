# Every tick. Does nothing at all unless automatic bulletins are switched on (scarecrow:auto_on).
execute if score #auto station matches 1 run scoreboard players add #ticks station 1
# 6000 ticks is five minutes, or a quarter of a Minecraft day.
execute if score #ticks station matches 6000.. run function scarecrow:auto
