# Readings. The wind is measured in crows: how many of the seven are blown off his arms.
execute store result score #wind station run random value 0..7
scoreboard players operation #perched station = #crows station
scoreboard players operation #perched station -= #wind station
# The sky: 0 clear, 1 rain, 2 thunder. (Thunder is always rain as well, so it is checked second.)
scoreboard players set #sky station 0
execute if predicate scarecrow:raining run scoreboard players set #sky station 1
execute if predicate scarecrow:thundering run scoreboard players set #sky station 2
execute store result score #time station run time query daytime
