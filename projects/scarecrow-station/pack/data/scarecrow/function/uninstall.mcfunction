# Takes the station down. Then /datapack disable "file/scarecrow-station" to stop it loading again.
scoreboard objectives remove station
tellraw @a ["",{"text":"[Scarecrow Station] ","color":"gold"},{"text":"The station is closed. The crows have been thanked for their service. The scarecrow stays: he lives there.","color":"yellow"}]
