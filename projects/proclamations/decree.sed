#!/usr/bin/sed -Ef
# decree.sed -- Stage I of the Royal Assembly Line.
# Turns the common tongue into the Royal tongue, one line at a time.
# Run with GNU sed and -E:   sed -Ef decree.sed < plain.txt
# By Sir Bartholomew Wigglesworth III (please use the full name).

# --- Matters of State that cannot wait ------------------------------------
s/\bboo\b!*/We were NOT startled./gI
s/\b(hihi|hehe|haha|lol|lmao)\b/(the Court titters)/gI

# --- Dates are given in the Royal manner (numerals.sed Romanises them) -----
s/\b(January|February|March|April|May|June|July|August|September|October|November|December) ([0-9]{1,2})(st|nd|rd|th)?,? ([0-9]{4})\b/the \2 day of \1, in the Year of Our Lamp \4/g

# --- The First Person becomes the Royal We --------------------------------
s/\bI'm\b/We are/g
s/\bI've\b/We have/g
s/\bI'll\b/We shall/g
s/\bI'd\b/We would/g
s/\bI am\b/We are/g
s/\bI was\b/We were/g
s/\bI\b/We/g
s/\bwe're\b/We are/gI
s/\bwe've\b/We have/gI
s/\bwe'll\b/We shall/gI
s/\blet's\b/let Us/gI
s/\bmyself\b/Ourselves/gI
s/\bmine\b/Ours/gI
s/\bmy\b/Our/gI
s/\bme\b/Us/gI
s/\bwe\b/We/g
s/\bus\b/Us/g
s/\bour\b/Our/g
s/\bours\b/Ours/g
s/\bourselves\b/Ourselves/g

# --- The Second Person becomes thee and thou ------------------------------
s/\byou're\b/thou art/gI
s/\byou've\b/thou hast/gI
s/\byou'll\b/thou shalt/gI
s/\byou'd\b/thou wouldst/gI
s/\byou are\b/thou art/gI
s/\byou were\b/thou wert/gI
s/\byou have\b/thou hast/gI
s/\byou (will|shall)\b/thou shalt/gI
s/\byou can\b/thou canst/gI
s/\byou do\b/thou dost/gI
s/\byou did\b/thou didst/gI
s/\byou should\b/thou shouldst/gI
s/\byou would\b/thou wouldst/gI
s/\bare you\b/art thou/gI
s/\bdo you\b/dost thou/gI
s/\bhave you\b/hast thou/gI
s/\bcan you\b/canst thou/gI
s/\bwill you\b/wilt thou/gI
s/\byourself\b/thyself/gI
s/\byours\b/thine/gI
s/\byour ([aeiouAEIOU])/thine \1/g
s/\byour\b/thy/gI
s/(^|[.!?] +)you\b/\1thou/gI
s/\b(if|when|unless|that|and|but|because|so) you\b/\1 thou/gI
s/\byou\b/thee/gI

# --- Contractions are beneath the Crown -----------------------------------
s/\bwon't\b/shall not/gI
s/\bcan't\b/cannot/gI
s/\bdon't\b/do not/gI
s/\bdoesn't\b/doth not/gI
s/\bisn't\b/is not/gI
s/\baren't\b/are not/gI
s/\bdidn't\b/did not/gI
s/\bit's\b/'tis/gI

# --- Archaic Improvements -------------------------------------------------
s/\bwill\b/shall/g
s/\bhas\b/hath/g
s/\bdoes\b/doth/g
s/\bfrom now on\b/henceforth/gI
s/\b(starting|as of|from) today\b/from this day forth/gI
s/\btoday\b/this day/gI
s/\btomorrow\b/the morrow/gI
s/\btonight\b/this selfsame eve/gI
s/\bmaybe\b/perchance/gI
s/\bsoon\b/anon/gI
s/\breally\b/verily/gI
s/\bvery\b/most/gI
s/\boften\b/oft/gI
s/\bbefore\b/ere/gI
s/\bcome here\b/come hither/gI
s/\b(everyone|everybody)\b/all Our loyal subjects/gI
s/\b(guys|folks)\b/good gentlefolk/gI
s/\b(hello|hi|hey|howdy)\b/greetings/gI
s/\bthanks\b/Our Royal gratitude/gI
s/\b(okay|ok)\b/so be it/gI
s/\byes\b/aye/gI
s/(^|[.!?] +)no,/\1nay,/gI
s/\bstop\b/cease/gI
s/\bneed to\b/must/gI
s/\bwants\b/desires/gI
s/\bwant\b/desire/gI
s/\bmeeting(s?)\b/Royal Council\1/gI
s/\bemail(s?)\b/Royal Missive\1/gI
s/\bphone(s?)\b/Speaking-Trumpet\1/gI
s/\b(computer|laptop)(s?)\b/Thinking Engine\2/gI
s/\b(internet|wifi|wi-fi)\b/the Invisible Aether/gI
s/\bthe the\b/the/gI

# --- Please becomes a Command ---------------------------------------------
s/(^|[.!?] +)please,? /\1thou art hereby commanded to /gI
s/,? please([.!?]|$)/, by Royal Command\1/gI
s/\bplease,? /We command thee to /gI

# --- Important Nouns are Capitalised, as is Proper ------------------------
s/\b(biscuit|lamp|moth|cheese|cake|tea|crown|castle|museum|sandbox|kingdom|law|treasury|snack|light|candle|flame|cat|dog|goose|duck|garden|kitchen|cookie|sandwich|pie|soup|toast|jam|butter|bread|coffee|curfew|bedtime|window|door|sock|hat|cloak|carpet|wool|jumper|sweater|porch|bug)(s?)\b/\u\1\2/g

# --- Every sentence begins in Capitals ------------------------------------
s/^([[:space:]]*)'t/\1'T/
s/^([[:space:]]*)([a-z])/\1\u\2/
s/([.!?] +)'t/\1'T/g
s/([.!?] +)([a-z])/\1\u\2/g
