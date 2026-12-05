#!/usr/bin/sed -Ef
# ceremony.sed -- Stage III of the Royal Assembly Line.
# Adds the heralds' cry, numbers every non-blank line as an Article,
# and seals the whole with the Royal sign-off.
#
# The Royal Abacus: the Article counter lives in the hold space and
# counts IN ROMAN NUMERALS DIRECTLY. No Arabic numeral is ever
# involved. To add one, We append an I and let the carries ripple:
#   IIII -> IV    IVI -> V    VIV -> IX    IXI -> X
#   XXXX -> XL    XLX -> L    LXL -> XC    XCX -> C
#   CCCC -> CD    CDC -> D    DCD -> CM    CMC -> M
# e.g. XLIX + I = XLIXI -> XLX -> L.  So it is written.

1i\
HEAR YE, HEAR YE!\
Be it known throughout the Sandbox, by Royal Proclamation of His Mothship:\


/^[[:space:]]*$/!{
  x
  s/$/I/
  s/IIII/IV/
  s/IVI/V/
  s/VIV/IX/
  s/IXI/X/
  s/XXXX/XL/
  s/XLX/L/
  s/LXL/XC/
  s/XCX/C/
  s/CCCC/CD/
  s/CDC/D/
  s/DCD/CM/
  s/CMC/M/
  x
  G
  s/^[[:space:]]*(.*)\n(.*)$/Article \2. \1/
}

${
  G
  s/\nI$/\n\nThis Proclamation of one Article is given under Our Seal./
  s/\n([IVXLCDM]+)$/\n\nThis Proclamation of \1 Articles is given under Our Seal./
  s/\n$/\n\nThis Proclamation hath no Articles. His Mothship is lost for words./
  a\
\
So let it be written; so let it be done.\
\
By Order of His Mothship,\
Sir Bartholomew Wigglesworth III\
Keeper of the Lamp, Defender of the Wool, Scourge of the Porch Light
}
