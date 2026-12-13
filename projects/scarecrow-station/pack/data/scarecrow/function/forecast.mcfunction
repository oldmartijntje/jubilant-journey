# /function scarecrow:forecast  -  the bulletin.
function scarecrow:observe
tellraw @a ["",{"text":"=== THE SCARECROW WEATHER STATION ===","color":"gold","bold":true}]
tellraw @a ["",{"text":"Brought to you by Thistlecombe's Weatherproof Straw.","color":"gray","italic":true}]
function scarecrow:report/when
function scarecrow:report/sky
function scarecrow:report/wind
function scarecrow:report/outlook
function scarecrow:sponsor
tellraw @a ["",{"text":"=== Ends. The scarecrow returns to the field. ===","color":"gold"}]
