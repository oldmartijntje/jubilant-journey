# Seven crows on the arms. The wind is however many were blown off.
tellraw @a ["",{"text":"Wind: ","color":"white","bold":true},{"score":{"name":"#perched","objective":"station"},"color":"green"},{"text":" of 7 crows still perched (","color":"white"},{"score":{"name":"#wind","objective":"station"},"color":"red"},{"text":" blown off).","color":"white"}]
execute if score #wind station matches 0 run tellraw @a ["",{"text":"  Calm. Every crow is sitting exactly where it sat yesterday, looking smug.","color":"gray"}]
execute if score #wind station matches 1..2 run tellraw @a ["",{"text":"  A light breeze. One or two crows have gone for a short walk in the air.","color":"gray"}]
execute if score #wind station matches 3..4 run tellraw @a ["",{"text":"  Blowy. Half the anemometer is circling the barn, complaining.","color":"gray"}]
execute if score #wind station matches 5..6 run tellraw @a ["",{"text":"  A gale. The crows that are left are holding on by one foot.","color":"gray"}]
execute if score #wind station matches 7 run tellraw @a ["",{"text":"  All seven crows gone. Either a full storm, or Mayor Mittens has come to inspect the field. Check for a cat.","color":"gray"}]
