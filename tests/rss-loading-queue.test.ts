import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { RSSService } from '../src/services';
import type { RSSFeed } from '../src/types';
import {
  RSS_XML,
  RSS2JSON_OK,
  JSON_FEED,
  HTML_PAGE,
  HTML_WITH_FEED_LINK,
  HTML_WITH_TWO_LINKS,
  makeTextResponse,
  decodedUrl,
} from './helpers';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('coda di attesa — timeout della fetch (10s)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('aborta una richiesta proxy bloccata dopo 10s e passa al fallback rss2json', async () => {
    const fetchMock = vi.fn((url: unknown, init?: RequestInit) => {
      if (String(url).includes('rss2json')) {
        return Promise.resolve(makeTextResponse(RSS2JSON_OK));
      }
      // proxy che non risponde mai: rifiuta solo quando il segnale viene abortito
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const err = new Error('The operation was aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const promise = RSSService.fetchFeed('https://example.com/feed.xml');

    await vi.advanceTimersByTimeAsync(9999);
    // dopo 9.999s la prima richiesta è ancora in attesa
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    // a 10.000s scatta l'abort e parte il fallback rss2json
    const items = await promise;

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1][0])).toContain('rss2json');
    expect(items[0].title).toBe('R2J item');
  });
});

describe('coda di attesa — fetchAllFeeds sequenziale per feed', () => {
  it('legge i feed uno alla volta (mai più di una fetch attiva)', async () => {
    let active = 0;
    let maxActive = 0;
    const resolvers: Array<() => void> = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(() => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        return new Promise<Response>((resolve) => {
          resolvers.push(() => {
            active -= 1;
            resolve(makeTextResponse(RSS_XML));
          });
        });
      }),
    );

    const feeds: RSSFeed[] = [1, 2, 3].map((i) => ({
      id: `f${i}`,
      url: `https://site${i}.com/feed.xml`,
      title: `F${i}`,
    }));

    const promise = RSSService.fetchAllFeeds(feeds);

    await vi.waitFor(() => expect(resolvers.length).toBe(1));
    expect(maxActive).toBe(1);

    resolvers[0]();
    await vi.waitFor(() => expect(resolvers.length).toBe(2));
    expect(maxActive).toBe(1);

    resolvers[1]();
    await vi.waitFor(() => expect(resolvers.length).toBe(3));

    resolvers[2]();
    const news = await promise;

    expect(maxActive).toBe(1);
    expect(news).toHaveLength(6); // 3 feed x 2 item
  });
});

describe('coda di attesa — firstSuccess in detectFeedUrl', () => {
  it('accetta subito un URL che è già un feed', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(makeTextResponse(RSS_XML)));
    vi.stubGlobal('fetch', fetchMock);

    const result = await RSSService.detectFeedUrl('https://site.com/feed.xml');

    expect(result).toEqual({ feedUrl: 'https://site.com/feed.xml', format: 'rss' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('scopre il feed dal <link rel="alternate"> nella pagina HTML', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: unknown) => {
        if (decodedUrl(url).endsWith('https://site.com/rss.xml')) {
          return Promise.resolve(makeTextResponse(RSS_XML));
        }
        return Promise.resolve(makeTextResponse(HTML_WITH_FEED_LINK));
      }),
    );

    const result = await RSSService.detectFeedUrl('https://site.com');

    expect(result).toEqual({ feedUrl: 'https://site.com/rss.xml', format: 'rss' });
  });

  it('sonda i path comuni (/feed, /rss, ...) e accetta un JSON Feed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: unknown) => {
        const u = decodedUrl(url);
        if (u.endsWith('https://site.com/feed')) {
          return Promise.resolve(makeTextResponse(JSON_FEED));
        }
        return Promise.resolve(makeTextResponse(HTML_PAGE));
      }),
    );

    const result = await RSSService.detectFeedUrl('https://site.com');

    expect(result).toEqual({ feedUrl: 'https://site.com/feed', format: 'json' });
  });

  it('risolve con la prima sonda che ha successo anche se un\'altra resta appesa', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn((url: unknown, init?: RequestInit) => {
        const u = decodedUrl(url);
        if (u.endsWith('https://site.com/ok.xml')) {
          return Promise.resolve(makeTextResponse(RSS_XML));
        }
        if (u.endsWith('https://site.com/hang.atom')) {
          return new Promise<Response>((_, reject) => {
            init?.signal?.addEventListener('abort', () => {
              const err = new Error('The operation was aborted');
              err.name = 'AbortError';
              reject(err);
            });
          });
        }
        return Promise.resolve(makeTextResponse(HTML_WITH_TWO_LINKS));
      }),
    );

    // non serve far scadere alcun timer: la sonda ok.xml vince subito
    const result = await RSSService.detectFeedUrl('https://site.com');

    expect(result).toEqual({ feedUrl: 'https://site.com/ok.xml', format: 'rss' });

    // cleanup: lascia scadere il timeout della sonda appesa
    await vi.advanceTimersByTimeAsync(10000);
  });

  it('usa rss2json come ultimo fallback quando le sonde dirette falliscono', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: unknown) => {
        if (String(url).includes('rss2json')) {
          return Promise.resolve(makeTextResponse(RSS2JSON_OK));
        }
        return Promise.resolve(makeTextResponse(HTML_PAGE));
      }),
    );

    const result = await RSSService.detectFeedUrl('https://site.com');

    expect(result).toEqual({ feedUrl: 'https://example.com/feed.xml', format: 'rss' });
  });

  it('restituisce null se ogni strategia fallisce', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: unknown) => {
        if (String(url).includes('rss2json')) {
          return Promise.resolve(
            makeTextResponse(JSON.stringify({ status: 'error', message: 'bad url' })),
          );
        }
        return Promise.resolve(makeTextResponse('nope', { ok: false, status: 404 }));
      }),
    );

    await expect(RSSService.detectFeedUrl('https://site.com')).resolves.toBeNull();
  });
});
