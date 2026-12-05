#!/usr/bin/sed -Ef
# numerals.sed -- Stage II of the Royal Assembly Line.
# Every honest integer from 1 to 3999 is converted to Roman numerals,
# in pure sed, with no arithmetic whatsoever: digits are melted into
# tally marks, the tally marks are sorted into ranks (ones, tens,
# hundreds, thousands), and the ranks are bundled (IIIII becomes V).
#
#   echo "We ate 49 biscuits in 2026." | sed -Ef numerals.sed
#   We ate XLIX biscuits in MMXXVI.
#
# Decimals, times and thousands separators (3.5, 10:30, 1,000, 1/2)
# are left alone, as are 0 and anything above 3999 (the Romans had
# no zero, and the Crown has no patience). Ordinals lose their suffix:
# "the 5th of December" becomes "the V of December".
#
# Workings, for the curious, shown for 2026:
#   mark     \x01 2026 \x02
#   split    2|0|2|6
#   melt     ii||ii|iiiiii
#   rank     MM||XX|IIIIII
#   bundle   MMXXVI
# \x01 and \x02 are invisible marker characters; plain text never has them.

# mark: ordinals first (dropping the suffix), then cardinals
s/\b([1-9][0-9]{0,2}|[1-3][0-9]{3})(st|nd|rd|th)\b/\x01\1\x02/g
s/\b([1-9][0-9]{0,2}|[1-3][0-9]{3})\b/\x01\1\x02/g

# unmark numbers that are part of 3.5, 10:30, 1,000 or 1/2
:protect
s/\x01([0-9]+)\x02([.:,\/][0-9\x01])/\1\2/
tprotect
s/([0-9\x02][.:,\/])\x01([0-9]+)\x02/\1\2/
tprotect

# split the digits with |
:split
s/(\x01[0-9|]*[0-9])([0-9])/\1|\2/
tsplit

# melt each digit into that many tally marks (i)
:melt
s/(\x01[0-9|i]*)0/\1/
s/(\x01[0-9|i]*)1/\1i/
s/(\x01[0-9|i]*)2/\1ii/
s/(\x01[0-9|i]*)3/\1iii/
s/(\x01[0-9|i]*)4/\1iiii/
s/(\x01[0-9|i]*)5/\1iiiii/
s/(\x01[0-9|i]*)6/\1iiiiii/
s/(\x01[0-9|i]*)7/\1iiiiiii/
s/(\x01[0-9|i]*)8/\1iiiiiiii/
s/(\x01[0-9|i]*)9/\1iiiiiiiii/
tmelt

# rank: the last group is ones (I), then tens (X), hundreds (C), thousands (M)
:ones
s/i(i*\x02)/I\1/
tones
:tens
s/i(i*\|I*\x02)/X\1/
ttens
:hundreds
s/i(i*\|X*\|I*\x02)/C\1/
thundreds
:thousands
s/i(i*\|C*\|X*\|I*\x02)/M\1/
tthousands
:unsplit
s/(\x01[IXCM]*)\|/\1/
tunsplit

# bundle (each rule may only look past higher ranks, or greed
# would bundle the wrong end): fives first, then the subtractive forms (VIIII is IX, IIII is IV)
:bundle
s/(\x01[MDCLX]*)IIIII/\1V/g
s/(\x01[MDCLX]*)VIIII/\1IX/g
s/(\x01[MDCLXV]*)IIII/\1IV/g
s/(\x01[MDC]*)XXXXX/\1L/g
s/(\x01[MDC]*)LXXXX/\1XC/g
s/(\x01[MDCL]*)XXXX/\1XL/g
s/(\x01M*)CCCCC/\1D/g
s/(\x01M*)DCCCC/\1CM/g
s/(\x01[MD]*)CCCC/\1CD/g
tbundle

# remove the invisible markers
s/[\x01\x02]//g
