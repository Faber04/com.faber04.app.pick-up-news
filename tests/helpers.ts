// Fixture e utility condivise dai test del servizio RSS.

export const RSS_XML = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>Example RSS</title>
    <link>https://example.com</link>
    <item>
      <title>First &amp; foremost</title>
      <link>https://example.com/a1</link>
      <description><![CDATA[<p>Body <b>one</b></p>]]></description>
      <pubDate>Mon, 15 Jan 2024 10:30:00 GMT</pubDate>
      <guid>guid-a1</guid>
      <author>Alice</author>
      <category>World</category>
      <category>Europe</category>
    </item>
    <item>
      <title>Second item</title>
      <link>https://example.com/a2</link>
      <description>Plain description</description>
      <pubDate>Tue, 16 Jan 2024 09:00:00 GMT</pubDate>
    </item>
  </channel>
</rss>`;

export const ATOM_XML = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Example Atom</title>
  <entry>
    <title>Atom entry</title>
    <link rel="alternate" href="https://example.com/atom-1"/>
    <id>urn:uuid:1</id>
    <published>2024-01-15T10:30:00Z</published>
    <updated>2024-01-16T11:00:00Z</updated>
    <summary>Atom summary</summary>
    <author><name>Bob</name></author>
  </entry>
</feed>`;

export const JSON_FEED = JSON.stringify({
  version: 'https://jsonfeed.org/version/1.1',
  title: 'Example JSON Feed',
  items: [
    {
      id: 'jf-1',
      title: 'JSON item',
      url: 'https://example.com/jf-1',
      content_html: '<p>Hi</p>',
      date_published: '2024-01-15T10:30:00Z',
      author: { name: 'Carol' },
      tags: ['tech', 'news'],
    },
    {
      id: 'jf-2',
      content_text: 'Plain text content',
      external_url: 'https://example.com/jf-2',
      date_modified: '2024-01-14T08:00:00Z',
    },
  ],
});

export const RSS2JSON_OK = JSON.stringify({
  status: 'ok',
  feed: { url: 'https://example.com/feed.xml' },
  items: [
    {
      title: 'R2J item',
      link: 'https://example.com/r2j-1',
      description: '<p>desc</p>',
      author: 'Dan',
      pubDate: '2024-01-15 10:30:00',
      guid: 'g-1',
      categories: ['c1'],
    },
    {
      title: 'No guid item',
      link: 'https://example.com/r2j-2',
    },
  ],
});

export const HTML_PAGE = '<!DOCTYPE html><html><head><title>Site</title></head><body><h1>Hi</h1></body></html>';

export const HTML_WITH_FEED_LINK = `<!DOCTYPE html>
<html><head>
<link rel="alternate" type="application/rss+xml" href="/rss.xml" title="RSS">
</head><body></body></html>`;

export const HTML_WITH_TWO_LINKS = `<!DOCTYPE html>
<html><head>
<link rel="alternate" type="application/rss+xml" href="/ok.xml" title="RSS">
<link rel="alternate" type="application/atom+xml" href="/hang.atom" title="Atom">
</head><body></body></html>`;

// Response fittizia compatibile con i metodi usati da RSSService (ok, status, text(), json()).
export const makeTextResponse = (
  body: string,
  init: { ok?: boolean; status?: number } = {},
): Response => {
  const { ok = true, status = 200 } = init;
  return {
    ok,
    status,
    text: () => Promise.resolve(body),
    json: () => Promise.resolve(JSON.parse(body)),
  } as unknown as Response;
};

// Estrae l'URL originale codificato dentro l'URL del proxy.
export const decodedUrl = (url: unknown): string => decodeURIComponent(String(url));
