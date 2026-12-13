# The outlook. Not a scientific forecast. The scarecrow has a strong feeling.
execute if score #sky station matches 0 if score #wind station matches ..2 run tellraw @a ["",{"text":"Outlook: ","color":"white","bold":true},{"text":"fine. A good day for standing in a field.","color":"white"}]
execute if score #sky station matches 0 if score #wind station matches 3.. run tellraw @a ["",{"text":"Outlook: ","color":"white","bold":true},{"text":"dry but lively. Hold on to your hat. He is holding on to his.","color":"white"}]
execute if score #sky station matches 1 run tellraw @a ["",{"text":"Outlook: ","color":"white","bold":true},{"text":"more rain. The crows advise an umbrella. The scarecrow cannot hold one.","color":"white"}]
execute if score #sky station matches 2 run tellraw @a ["",{"text":"Outlook: ","color":"white","bold":true},{"text":"stay indoors. The scarecrow will stay out. It is his job.","color":"white"}]
