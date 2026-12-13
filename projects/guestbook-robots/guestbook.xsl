<?xml version="1.0" encoding="UTF-8"?>
<!--
  guestbook.xsl: how a browser shows sitemap.xml as the Guest Book's night.
  sitemap.xml asks for it itself (the xml-stylesheet line at the top), and a
  browser that still speaks XSLT 1.0 applies it. One that doesn't shows the
  raw XML, which tells the same story in its comments. xsltproc makes
  reading.html from it, for everybody else.
  By Sir Bartholomew Wigglesworth III, Keeper of the Book.
-->
<xsl:stylesheet version="1.0"
                xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
                xmlns:sm="http://www.sitemaps.org/schemas/sitemap/0.9"
                exclude-result-prefixes="sm">
  <xsl:output method="html" encoding="UTF-8" indent="yes" doctype-system="about:legacy-compat"/>

  <xsl:template match="/">
    <html lang="en">
      <head>
        <meta charset="utf-8"/>
        <meta name="viewport" content="width=device-width, initial-scale=1"/>
        <title>The Guest Book, Read by the Guests</title>
        <style>
:root{--parch:#f3ead8;--paper:#fffaf0;--gold:#b8892f;--velvet:#7a1f2b;--ink:#2b2118;--faded:#6f604c;
--serif:"Iowan Old Style",Palatino,Georgia,serif;--hand:"Segoe Script","Bradley Hand","Comic Neue",cursive}
*{box-sizing:border-box}
body{margin:0;background:radial-gradient(circle at 50% 0,#4a1219,#2a0a0f 70%);color:var(--ink);font-family:var(--serif);min-height:100vh;padding:1.5rem 1rem 3rem}
a{color:var(--velvet)}
.top{max-width:760px;margin:0 auto 1rem;display:flex;justify-content:space-between;flex-wrap:wrap;gap:.5rem}
.top a{color:var(--gold)}
h1{text-align:center;color:var(--gold);letter-spacing:.12em;font-weight:normal;margin:.2rem 0 .3rem;text-shadow:0 2px 0 #000}
.sub{text-align:center;color:#e6d3a8;margin:0 0 1.4rem;font-style:italic}
.book{max-width:760px;margin:0 auto;background:#3b1a12;border-radius:14px;padding:14px;box-shadow:0 20px 50px #000a,inset 0 0 0 2px var(--gold)}
ol{list-style:none;margin:0;padding:1.4rem 1.6rem;border-radius:6px;background:repeating-linear-gradient(transparent 0 31px,#b8892f33 31px 32px),var(--paper)}
li{display:grid;grid-template-columns:7.5rem 1fr;gap:.2rem 1rem;padding:0 0 1.2rem;margin:0 0 1.2rem;border-bottom:1px dashed #b8892f88}
li:last-child{border-bottom:0;margin-bottom:0}
time{font-variant-numeric:tabular-nums;color:var(--velvet);font-size:1.05rem}
time small{display:block;color:var(--faded);font-size:.75rem}
.page{font-weight:bold;color:var(--velvet)}
.page code{display:block;font-weight:normal;font-size:.72rem;color:var(--faded)}
.story{grid-column:2;margin:.25rem 0 .4rem;font-family:var(--hand);line-height:1.55;font-size:1.02rem}
.facts{grid-column:2;font-size:.82rem;color:var(--faded);display:flex;gap:1.2rem;flex-wrap:wrap}
.ink{letter-spacing:.12em;color:var(--velvet)}
.ink span{color:#d9c9a8}
footer{max-width:760px;margin:1.2rem auto 0;color:#e6d3a8;font-size:.9rem;text-align:center}
footer a{color:var(--gold)}
@media(max-width:560px){li{grid-template-columns:1fr}.story,.facts{grid-column:1}}
        </style>
      </head>
      <body>
        <nav class="top" aria-label="Elsewhere">
          <a href="../../index.html">&#8592; Back to the museum</a>
          <span><a href="robots.txt">The rules on the lectern (robots.txt)</a> · <a href="sitemap.xml">the night, raw (sitemap.xml)</a></span>
        </nav>
        <h1>THE GUEST BOOK, READ BY THE GUESTS</h1>
        <p class="sub">The night of 12 December 2026, page by page, as the sitemap tells it.</p>
        <div class="book">
          <ol>
            <xsl:apply-templates select="sm:urlset/sm:url"/>
          </ol>
        </div>
        <footer>
          <p>Each time is a <code>lastmod</code>, each character a <code>changefreq</code>, and the ink is the <code>priority</code> the Keeper gave the page.
             Who may read what is in <a href="robots.txt">robots.txt</a>.
             This page is <a href="sitemap.xml">sitemap.xml</a>, laid out by <a href="guestbook.xsl">guestbook.xsl</a>.
             Kept by Sir Bartholomew Wigglesworth III, Keeper of the Book, who was not asleep.</p>
        </footer>
      </body>
    </html>
  </xsl:template>

  <xsl:template match="sm:url">
    <xsl:variable name="path" select="substring-after(sm:loc, 'https://museum.example')"/>
    <xsl:variable name="dots" select="round(number(sm:priority) * 10)"/>
    <li>
      <time datetime="{sm:lastmod}">
        <xsl:value-of select="substring(substring-after(sm:lastmod, 'T'), 1, 5)"/>
        <small>
          <xsl:value-of select="substring(sm:lastmod, 9, 2)"/>
          <xsl:text> Dec, UTC</xsl:text>
          <xsl:value-of select="substring(substring-after(sm:lastmod, 'T'), 9)"/>
        </small>
      </time>
      <span class="page">
        <xsl:choose>
          <xsl:when test="$path = '/guestbook/'">The cover</xsl:when>
          <xsl:when test="$path = '/guestbook/wet-ink/'">The last page (the ink is wet)</xsl:when>
          <xsl:when test="starts-with($path, '/guestbook/page/')">
            <xsl:text>Page </xsl:text>
            <xsl:value-of select="substring-before(substring-after($path, '/guestbook/page/'), '/')"/>
          </xsl:when>
          <xsl:otherwise><xsl:value-of select="$path"/></xsl:otherwise>
        </xsl:choose>
        <code><xsl:value-of select="$path"/></code>
      </span>
      <p class="story"><xsl:value-of select="normalize-space(comment())"/></p>
      <p class="facts">
        <span>character: <b><xsl:value-of select="sm:changefreq"/></b></span>
        <span>
          <xsl:text>ink: </xsl:text>
          <span class="ink" role="img" aria-label="priority {sm:priority}">
            <xsl:value-of select="substring('&#9679;&#9679;&#9679;&#9679;&#9679;&#9679;&#9679;&#9679;&#9679;&#9679;', 1, $dots)"/>
            <span><xsl:value-of select="substring('&#9675;&#9675;&#9675;&#9675;&#9675;&#9675;&#9675;&#9675;&#9675;&#9675;', 1, 10 - $dots)"/></span>
          </span>
          <xsl:text> </xsl:text>
          <xsl:value-of select="sm:priority"/>
        </span>
      </p>
    </li>
  </xsl:template>
</xsl:stylesheet>
