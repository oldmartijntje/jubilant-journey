# The station opens. Run by the #minecraft:load tag on /reload.
# Kept by Sir Bartholomew Wigglesworth III, Clerk of the Weather.
scoreboard objectives add station dummy "Scarecrow Station"
# Seven crows sit on the scarecrow's arms. They are the anemometer.
scoreboard players set #crows station 7
scoreboard players set #ticks station 0
scoreboard players add #auto station 0
tellraw @a ["",{"text":"[Scarecrow Station] ","color":"gold"},{"text":"The scarecrow is at his post. Type ","color":"yellow"},{"text":"/function scarecrow:forecast","color":"green"},{"text":" for the bulletin, or ","color":"yellow"},{"text":"/function scarecrow:help","color":"green"},{"text":".","color":"yellow"}]
function scarecrow:sponsor
