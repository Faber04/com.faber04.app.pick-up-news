import { describe, it, expect, vi, afterEach } from 'vitest';
import { RSSService } from '../src/services';
import type { RSSFeed } from '../src/types';
import { RSS_XML, HTML_PAGE, makeTextResponse } from './helpers';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('codifica dei testi dei feed', () => {
  it('rimuove il BOM (\uFEFF) prima del parsing', () => {
    const items = RSSService.parseXML(`\uFEFF${RSS_XML}`);

    expect(items).toHaveLength(2);
    expect(items[0].title).toBe('First & foremost');
  });

  it('decodifica le entity XML predefined e numeriche nei titoli', () => {
    const xml =
      '<rss version="2.0"><channel><item>' +
      '<title>Fish &amp; Chips &#8212; Caf&#233; &quot;News&quot;</title>' +
      '<link>https://x/1</link></item></channel></rss>';

    expect(RSSService.parseXML(xml)[0].title).toBe('Fish & Chips — Café "News"');
  });

  it('entity HTML nominate non XML (&eacute;) rendono il documento malformato: [] senza crash', () => {
    const xml =
      '<rss version="2.0"><channel><item>' +
      '<title>Caf&eacute;</title><link>https://x/1</link>' +
      '</item></channel></rss>';

    // &eacute; non è un'entity XML predefined: il parser XML segnala errore e parseXML torna []
    expect(RSSService.parseXML(xml)).toEqual([]);
  });

  it('mantiene verbatim il contenuto CDATA', () => {
    const items = RSSService.parseXML(RSS_XML);

    expect(items[0].contentSnippet).toBe('<p>Body <b>one</b></p>');
  });

  it('preserva emoji, accenti e caratteri non latini', () => {
    const xml =
      '<rss version="2.0"><channel><item>' +
      '<title>àèé 🎉 日本語</title><link>https://x/2</link>' +
      '<description>Testo con àccenti e 🎉</description>' +
      '</item></channel></rss>';

    const items = RSSService.parseXML(xml);
    expect(items[0].title).toBe('àèé 🎉 日本語');
    expect(items[0].contentSnippet).toBe('Testo con àccenti e 🎉');
  });

  it('restituisce [] per un documento HTML (non è un feed)', () => {
    expect(RSSService.parseXML(HTML_PAGE)).toEqual([]);
  });

  it('restituisce [] invece di lanciare errori per XML malformato', () => {
    expect(RSSService.parseXML('<rss><channel><item><title>unclosed')).toEqual([]);
    expect(RSSService.parseXML('not xml at all {{{')).toEqual([]);
  });
});

describe('risposte malformate dal proxy', () => {
  it('lancia errore se il proxy restituisce una pagina HTML (404/pagina errore)', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(makeTextResponse(HTML_PAGE))));

    await expect(RSSService.fetchViaCorsproxy('https://x/feed')).rejects.toThrow(
      'corsproxy returned HTML',
    );
  });

  it('lancia errore se il body della risposta è vuoto', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(makeTextResponse('   '))));

    await expect(RSSService.fetchViaCorsproxy('https://x/feed')).rejects.toThrow(
      'Empty response from corsproxy',
    );
  });

  it('lancia errore se lo status HTTP non è ok', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(makeTextResponse('nope', { ok: false, status: 404 }))),
    );

    await expect(RSSService.fetchViaCorsproxy('https://x/feed')).rejects.toThrow(
      'corsproxy HTTP error: 404',
    );
  });

  it('lancia errore se il body inizia con "{" ma non è JSON valido', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(makeTextResponse('{not valid json'))));

    await expect(RSSService.fetchViaCorsproxy('https://x/feed')).rejects.toThrow(
      'Invalid JSON feed response',
    );
  });

  it('restituisce [] se il JSON è valido ma non è un JSON Feed', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(makeTextResponse('{"foo": 1}'))));

    await expect(RSSService.fetchViaCorsproxy('https://x/feed')).resolves.toEqual([]);
  });
});

describe('date con formato non ISO', () => {
  it('normalizza "YYYY-MM-DD HH:MM:SS" nell\'ordinamento di fetchAllFeeds', async () => {
    const xml =
      '<?xml version="1.0"?><rss version="2.0"><channel>' +
      '<item><title>space-older</title><link>https://x/1</link><guid>s1</guid>' +
      '<pubDate>2024-01-15 10:30:00</pubDate></item>' +
      '<item><title>iso-newer</title><link>https://x/2</link><guid>s2</guid>' +
      '<pubDate>2024-01-16T09:00:00Z</pubDate></item>' +
      '</channel></rss>';

    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(makeTextResponse(xml))));

    const feeds: RSSFeed[] = [{ id: 'f1', url: 'https://x/feed.xml', title: 'X' }];
    const news = await RSSService.fetchAllFeeds(feeds);

    expect(news.map((n) => n.title)).toEqual(['iso-newer', 'space-older']);
  });
});
