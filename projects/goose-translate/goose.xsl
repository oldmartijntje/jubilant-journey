<?xml version="1.0" encoding="UTF-8"?>
<!--
  The Gerald Translation Service. Translates any web page into Goose.
  XSLT 1.0, by Wick. Every word becomes a honk of about the same length, with the
  same capitals; punctuation follows it home. The page's tags, links, layout and
  pictures are left exactly as they were: it is the same page, only gooser.

    bash projects/goose-translate/goose.sh some-page.html > goose.html
    bash projects/goose-translate/goose.sh some-page.html bloop    (Bloop proofreads it too: no semicolons)

  (XML forbids two hyphens in a row inside a comment, so the xsltproc flags live in goose.sh.)

  Code is not translated. Geese cannot read code. (Neither can Bloop, but Bloop eats it.)
-->
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
  <xsl:output method="html" encoding="UTF-8"/>
  <xsl:param name="bloop" select="0"/>

  <xsl:variable name="lower" select="'abcdefghijklmnopqrstuvwxyzàáâäçèéêëìíîïñòóôöùúûü'"/>
  <xsl:variable name="upper" select="'ABCDEFGHIJKLMNOPQRSTUVWXYZÀÁÂÄÇÈÉÊËÌÍÎÏÑÒÓÔÖÙÚÛÜ'"/>
  <xsl:variable name="letters" select="concat($lower, $upper)"/>

  <!-- Everything is copied as it is... -->
  <xsl:template match="@*|node()">
    <xsl:copy><xsl:apply-templates select="@*|node()"/></xsl:copy>
  </xsl:template>

  <!-- ...except that the title, the alt text and the tooltips are translated too... -->
  <xsl:template match="@alt|@title|@aria-label|@placeholder">
    <xsl:attribute name="{name()}"><xsl:call-template name="honk-text"><xsl:with-param name="text" select="."/></xsl:call-template></xsl:attribute>
  </xsl:template>

  <!-- ...and code, scripts and styles are left alone (only Bloop touches them). -->
  <xsl:template match="script//text()|style//text()|code//text()|pre//text()|kbd//text()|samp//text()">
    <xsl:call-template name="bloop"><xsl:with-param name="text" select="."/></xsl:call-template>
  </xsl:template>

  <xsl:template match="text()">
    <xsl:call-template name="honk-text"><xsl:with-param name="text" select="."/></xsl:call-template>
  </xsl:template>

  <!-- A stamp at the foot of the body, so nobody mistakes it for the original. -->
  <xsl:template match="body">
    <xsl:copy>
      <xsl:apply-templates select="@*|node()"/>
      <p style="font: italic .8rem Georgia, serif; text-align: center; opacity: .7; margin: 2rem 0">Translated into Goose by the Gerald Translation Service. Honk responsibly.</p>
    </xsl:copy>
  </xsl:template>

  <!-- ===================================================================== -->

  <xsl:template name="bloop">
    <xsl:param name="text"/>
    <xsl:choose>
      <xsl:when test="$bloop = 1"><xsl:value-of select="translate($text, ';', '')"/></xsl:when>
      <xsl:otherwise><xsl:value-of select="$text"/></xsl:otherwise>
    </xsl:choose>
  </xsl:template>

  <!-- Walk the text one space at a time (XSLT 1.0 has no loops, only recursion), honking each word. -->
  <xsl:template name="honk-text">
    <xsl:param name="text"/>
    <xsl:choose>
      <xsl:when test="contains($text, ' ')">
        <xsl:call-template name="honk-word"><xsl:with-param name="word" select="substring-before($text, ' ')"/></xsl:call-template>
        <xsl:text> </xsl:text>
        <xsl:call-template name="honk-text"><xsl:with-param name="text" select="substring-after($text, ' ')"/></xsl:call-template>
      </xsl:when>
      <xsl:otherwise>
        <xsl:call-template name="honk-word"><xsl:with-param name="word" select="$text"/></xsl:call-template>
      </xsl:otherwise>
    </xsl:choose>
  </xsl:template>

  <!-- One word. Letters become a honk; whatever isn't a letter (punctuation, digits,
       newlines, emoji) follows it, in order. "Hello," becomes "Hoonk,". -->
  <xsl:template name="honk-word">
    <xsl:param name="word"/>
    <xsl:variable name="rest" select="translate($word, $letters, '')"/>
    <xsl:variable name="n" select="string-length($word) - string-length($rest)"/>
    <xsl:variable name="only" select="translate($word, translate($word, $letters, ''), '')"/>
    <xsl:variable name="lead" select="substring-before($word, substring($only, 1, 1))"/>
    <xsl:choose>
      <xsl:when test="$n = 0">
        <xsl:call-template name="bloop"><xsl:with-param name="text" select="$word"/></xsl:call-template>
      </xsl:when>
      <xsl:otherwise>
        <xsl:variable name="honk"><xsl:call-template name="honk"><xsl:with-param name="n" select="$n"/></xsl:call-template></xsl:variable>
        <xsl:variable name="first" select="substring($only, 1, 1)"/>
        <!-- Leading punctuation (an opening quote or bracket) stays in front. -->
        <xsl:call-template name="bloop"><xsl:with-param name="text" select="$lead"/></xsl:call-template>
        <xsl:choose>
          <!-- ALL CAPS stays ALL CAPS (a shouted word is a shouted honk). -->
          <xsl:when test="$n &gt; 1 and translate($only, $lower, '') = $only">
            <xsl:value-of select="translate($honk, $lower, $upper)"/>
          </xsl:when>
          <xsl:when test="translate($first, $upper, '') = ''">
            <xsl:value-of select="concat(translate(substring($honk, 1, 1), $lower, $upper), substring($honk, 2))"/>
          </xsl:when>
          <xsl:otherwise><xsl:value-of select="$honk"/></xsl:otherwise>
        </xsl:choose>
        <xsl:call-template name="bloop"><xsl:with-param name="text" select="substring($rest, string-length($lead) + 1)"/></xsl:call-template>
      </xsl:otherwise>
    </xsl:choose>
  </xsl:template>

  <!-- A honk of n letters: h, hm, hnk, honk, hoonk, hooonk... -->
  <xsl:template name="honk">
    <xsl:param name="n"/>
    <xsl:choose>
      <xsl:when test="$n = 1">h</xsl:when>
      <xsl:when test="$n = 2">hm</xsl:when>
      <xsl:when test="$n = 3">hnk</xsl:when>
      <xsl:otherwise>h<xsl:call-template name="oo"><xsl:with-param name="n" select="$n - 3"/></xsl:call-template>nk</xsl:otherwise>
    </xsl:choose>
  </xsl:template>
  <xsl:template name="oo">
    <xsl:param name="n"/>
    <xsl:if test="$n &gt; 0">o<xsl:call-template name="oo"><xsl:with-param name="n" select="$n - 1"/></xsl:call-template></xsl:if>
  </xsl:template>
</xsl:stylesheet>
