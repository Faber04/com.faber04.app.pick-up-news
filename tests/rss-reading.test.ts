import { describe, it, expect, vi, afterEach } from 'vitest';
import { RSSService } from '../src/services';
import type { RSSFeed } from '../src/types';
import {
  RSS_XML,
  ATOM_XML,
  JSON_FEED,
  RSS2JSON_OK,
  makeTextResponse,
  decodedUrl,
} from './helpers';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('parseXML — RSS 2.0', () => {
  it('parsa item con title, link, description, pubDate, guid, creator e categorie', () => {
    const items = RSSService.parseXML(RSS_XML);

    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      title: 'First & foremost',
      link: 'https://example.com/a1',
      contentSnippet: '<p>Body <b>one</b></p>',
      summary: '<p>Body <b>one</b></p>',
      pubDate: 'Mon, 15 Jan 2024 10:30:00 GMT',
      isoDate: 'Mon, 15 Jan 2024 10:30:00 GMT',
      guid: 'guid-a1',
      creator: 'Alice',
      categories: ['World', 'Europe'],
    });
  });

  it('usa il link come guid quando il guid manca', () => {
    const items = RSSService.parseXML(RSS_XML);

    expect(items[1].guid).toBe('https://example.com/a2');
    expect(items[1].creator).toBe('');
  });
});

describe('parseXML — Atom', () => {
  it('parsa entry Atom con link alternate, id, date, summary e autore', () => {
    const items = RSSService.parseXML(ATOM_XML);

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      title: 'Atom entry',
      link: 'https://example.com/atom-1',
      contentSnippet: 'Atom summary',
      // pubDate cade su "updated" quando presente
      pubDate: '2024-01-16T11:00:00Z',
      guid: 'urn:uuid:1',
      creator: 'Bob',
      categories: [],
    });
  });
});

describe('fetchViaCorsproxy — JSON Feed', () => {
  it('parsa un JSON Feed restituito dal proxy', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(makeTextResponse(JSON_FEED))));

    const items = await RSSService.fetchViaCorsproxy('https://example.com/feed.json');

    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      title: 'JSON item',
      link: 'https://example.com/jf-1',
      contentSnippet: '<p>Hi</p>',
      pubDate: '2024-01-15T10:30:00Z',
      guid: 'jf-1',
      creator: 'Carol',
      categories: ['tech', 'news'],
    });
    // content_text + external_url + date_modified
    expect(items[1]).toMatchObject({
      title: '',
      link: 'https://example.com/jf-2',
      contentSnippet: 'Plain text content',
      pubDate: '2024-01-14T08:00:00Z',
      guid: 'jf-2',
    });
  });
});

describe('parseRSS2JSONFeed', () => {
  it('mappa la risposta rss2json e usa il link come fallback del guid', () => {
    const data = JSON.parse(RSS2JSON_OK);
    const items = RSSService.parseRSS2JSONFeed(data);

    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      title: 'R2J item',
      link: 'https://example.com/r2j-1',
      contentSnippet: '<p>desc</p>',
      pubDate: '2024-01-15 10:30:00',
      guid: 'g-1',
      creator: 'Dan',
      categories: ['c1'],
    });
    expect(items[1].guid).toBe('https://example.com/r2j-2');
  });

  it('restituisce [] se items non è un array', () => {
    expect(RSSService.parseRSS2JSONFeed({ status: 'ok' })).toEqual([]);
  });
});

describe('fetchFeed — catena di fallback', () => {
  it('passa a rss2json quando il corsproxy risponde con errore HTTP', async () => {
    const fetchMock = vi.fn((url: unknown) => {
      if (String(url).includes('rss2json')) {
        return Promise.resolve(makeTextResponse(RSS2JSON_OK));
      }
      return Promise.resolve(makeTextResponse('Server Error', { ok: false, status: 500 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    const items = await RSSService.fetchFeed('https://example.com/feed.xml');

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(items).toHaveLength(2);
    expect(items[0].title).toBe('R2J item');
  });

  it('lancia un errore quando entrambi i proxy falliscono', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(makeTextResponse('err', { ok: false, status: 500 }))),
    );

    await expect(RSSService.fetchFeed('https://example.com/feed.xml')).rejects.toThrow(
      'Failed to fetch RSS feed',
    );
  });
});

describe('fetchAllFeeds — lettura di più feed', () => {
  const itemXml = (title: string, pubDate: string, guid: string) =>
    `<item><title>${title}</title><link>https://x/${guid}</link>` +
    `<description>desc ${title}</description><pubDate>${pubDate}</pubDate>` +
    `<guid>${guid}</guid></item>`;
  const rssDoc = (items: string) =>
    `<?xml version="1.0"?><rss version="2.0"><channel>${items}</channel></rss>`;

  it('unisce gli item, ordina dal più recente e isola gli errori dei singoli feed', async () => {
    const feedA = rssDoc(
      itemXml('A-old', '2024-01-15 10:30:00', 'a1') + itemXml('A-new', '2024-01-16T09:00:00Z', 'a2'),
    );
    const feedB = rssDoc(itemXml('B-item', '2024-01-17T08:00:00Z', 'b1'));

    vi.stubGlobal(
      'fetch',
      vi.fn((url: unknown) => {
        const u = decodedUrl(url);
        if (u.includes('https://a.com/feed.xml')) {
          return Promise.resolve(makeTextResponse(feedA));
        }
        if (u.includes('https://b.com/feed.xml')) {
          return Promise.resolve(makeTextResponse(feedB));
        }
        // feed C: rete giù su entrambi i proxy
        return Promise.reject(new Error('network down'));
      }),
    );

    const feeds: RSSFeed[] = [
      { id: 'fa', url: 'https://a.com/feed.xml', title: 'Feed A' },
      { id: 'fb', url: 'https://b.com/feed.xml', title: 'Feed B' },
      { id: 'fc', url: 'https://c.com/feed.xml', title: 'Feed C' },
    ];

    const news = await RSSService.fetchAllFeeds(feeds);

    // B più recente di A-new più recente di A-old (A-old usa il formato data con spazio)
    expect(news.map((n) => n.title)).toEqual(['B-item', 'A-new', 'A-old']);
    expect(news[0].feedId).toBe('fb');
    expect(news[0].feedTitle).toBe('Feed B');
    expect(news[0].truncatedDescription).toBe('desc B-item');
    // il feed C fallito non blocca gli altri e non produce item
    expect(news.some((n) => n.feedId === 'fc')).toBe(false);
  });
});

describe('truncateDescription', () => {
  it('lascia invariato un testo più corto del limite', () => {
    expect(RSSService.truncateDescription('short text', 120)).toBe('short text');
  });

  it('tronca a maxLength caratteri di testo ignorando i tag e chiude i tag aperti', () => {
    const html = `<p>${'a'.repeat(200)}</p>`;
    expect(RSSService.truncateDescription(html, 120)).toBe(`<p>${'a'.repeat(120)}</p>...`);
  });

  it('chiude un tag inline non chiuso', () => {
    expect(RSSService.truncateDescription(`<b>${'x'.repeat(200)}`, 10)).toBe(
      `<b>${'x'.repeat(10)}</b>...`,
    );
  });

  it('non chiude i tag void (img, br, ...)', () => {
    const result = RSSService.truncateDescription('<img src="a.png">hello world foo bar', 10);
    expect(result).toBe('<img src="a.png">hello worl...');
    expect(result).not.toContain('</img>');
  });
});

describe('normalizeUrl / validateFeedUrl', () => {
  it('aggiunge https:// quando il protocollo manca', () => {
    expect(RSSService.normalizeUrl('example.com')).toBe('https://example.com');
    expect(RSSService.normalizeUrl('www.example.com/feed')).toBe('https://www.example.com/feed');
  });

  it('lascia invariati gli URL già completi', () => {
    expect(RSSService.normalizeUrl('http://a.com/f')).toBe('http://a.com/f');
    expect(RSSService.normalizeUrl('https://a.com/f')).toBe('https://a.com/f');
  });

  it('valida URL brevi e completi, rifiuta stringhe non URL', () => {
    expect(RSSService.validateFeedUrl('example.com')).toBe(true);
    expect(RSSService.validateFeedUrl('https://example.com/feed.xml')).toBe(true);
    expect(RSSService.validateFeedUrl('not a url')).toBe(false);
    expect(RSSService.validateFeedUrl('')).toBe(false);
  });
});
