import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAppState } from '../src/hooks/useAppState';
import { RSSService } from '../src/services';
import type { LocaleDictionary } from '../src/i18n';
import type { NewsItem } from '../src/types';

const messages: LocaleDictionary['errors'] = {
  invalidFeedUrl: 'URL feed RSS non valido',
  autoDetectFailed: 'Feed non rilevato automaticamente.',
  duplicateFeed: 'Feed già presente',
  refreshFeedFailed: 'Impossibile aggiornare il feed',
  fetchNewsFailed: 'Impossibile recuperare le news',
  invalidImportFile: 'File di importazione non valido.',
};

// Evita il seeding del feed di default (BBC) all'avvio del hook.
const seedNoDefaultFeeds = () => {
  localStorage.setItem('pickUpNews_feeds', '[]');
  localStorage.setItem('pickUpNews_defaultFeedsVersion', '2');
  localStorage.setItem('pickUpNews_defaultFeedsOptOut', 'true');
};

const seedOneFeed = () => {
  localStorage.setItem(
    'pickUpNews_feeds',
    JSON.stringify([{ id: 'f1', url: 'https://a.com/feed.xml', title: 'Feed A' }]),
  );
  localStorage.setItem('pickUpNews_defaultFeedsVersion', '2');
};

const makeNewsItem = (guid: string, title: string): NewsItem => ({
  feedId: 'f1',
  feedTitle: 'Feed A',
  title,
  link: `https://a.com/${guid}`,
  guid,
  pubDate: '2024-01-15T10:30:00Z',
  isoDate: '2024-01-15T10:30:00Z',
  truncatedDescription: `desc ${title}`,
});

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('useAppState — coda di attesa degli addFeed (pendingAddUrlsRef)', () => {
  it('due addFeed simultanei sullo stesso URL producono una sola aggiunta', async () => {
    seedNoDefaultFeeds();
    let resolveDetect: (value: { feedUrl: string; format: 'rss' } | null) => void = () => undefined;
    vi.spyOn(RSSService, 'detectFeedUrl').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveDetect = resolve;
        }),
    );

    const { result } = renderHook(() => useAppState(messages));

    let first = Promise.resolve(false);
    let second = Promise.resolve(false);
    await act(async () => {
      first = result.current.addFeed('example.com/feed', 'Test');
      second = result.current.addFeed('example.com/feed', 'Test');
      resolveDetect({ feedUrl: 'https://example.com/feed', format: 'rss' });
      await first;
      await second;
    });

    expect(await first).toBe(true);
    expect(await second).toBe(false);
    expect(result.current.state.feeds).toHaveLength(1);
    expect(result.current.state.feeds[0].url).toBe('https://example.com/feed');
    expect(result.current.state.loading).toBe(false);
    expect(result.current.state.error).toBeNull();
  });

  it('rifiuta un URL non valido senza chiamare la detection e imposta l\'errore', async () => {
    seedNoDefaultFeeds();
    const detectSpy = vi.spyOn(RSSService, 'detectFeedUrl');
    const { result } = renderHook(() => useAppState(messages));

    let ok = true;
    await act(async () => {
      ok = await result.current.addFeed('not a url', 'Bad');
    });

    expect(ok).toBe(false);
    expect(result.current.state.error).toBe(messages.invalidFeedUrl);
    expect(result.current.state.feeds).toHaveLength(0);
    expect(detectSpy).not.toHaveBeenCalled();
  });

  it('rifiuta un feed duplicato (stesso URL già in lista)', async () => {
    localStorage.setItem(
      'pickUpNews_feeds',
      JSON.stringify([{ id: 'f1', url: 'https://example.com/feed', title: 'Existing' }]),
    );
    localStorage.setItem('pickUpNews_defaultFeedsVersion', '2');
    vi.spyOn(RSSService, 'detectFeedUrl').mockResolvedValue({
      feedUrl: 'https://example.com/feed',
      format: 'rss',
    });

    const { result } = renderHook(() => useAppState(messages));

    let ok = true;
    await act(async () => {
      ok = await result.current.addFeed('example.com/feed', 'Dup');
    });

    expect(ok).toBe(false);
    expect(result.current.state.error).toBe(messages.duplicateFeed);
    expect(result.current.state.feeds).toHaveLength(1);
  });
});

describe('useAppState — coda di attesa di refreshNews (loading)', () => {
  it('senza feed non entra mai in stato di loading', async () => {
    seedNoDefaultFeeds();
    const fetchSpy = vi.spyOn(RSSService, 'fetchAllFeeds');
    const { result } = renderHook(() => useAppState(messages));

    await act(async () => {
      await result.current.refreshNews();
    });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result.current.state.loading).toBe(false);
    expect(result.current.state.news).toEqual([]);
  });

  it('loading=true mentre la lettura è in coda, poi news popolate e loading=false', async () => {
    seedOneFeed();
    let resolveFetch: (value: NewsItem[]) => void = () => undefined;
    vi.spyOn(RSSService, 'fetchAllFeeds').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        }),
    );

    const { result } = renderHook(() => useAppState(messages));

    let pending = Promise.resolve();
    await act(async () => {
      pending = result.current.refreshNews('manual');
    });

    // la lettura è ancora in coda: loading acceso
    expect(result.current.state.loading).toBe(true);

    await act(async () => {
      resolveFetch([makeNewsItem('g1', 'Hello')]);
      await pending;
    });

    expect(result.current.state.loading).toBe(false);
    expect(result.current.state.news).toHaveLength(1);
    expect(result.current.state.news[0].title).toBe('Hello');
    expect(result.current.state.error).toBeNull();
    expect(result.current.isInitialNewsLoadComplete).toBe(true);
  });

  it('se la lettura fallisce, loading torna false e viene impostato l\'errore', async () => {
    seedOneFeed();
    vi.spyOn(RSSService, 'fetchAllFeeds').mockRejectedValue(new Error('boom'));

    const { result } = renderHook(() => useAppState(messages));

    await act(async () => {
      await result.current.refreshNews();
    });

    expect(result.current.state.loading).toBe(false);
    expect(result.current.state.error).toBe('boom');
    expect(result.current.isInitialNewsLoadComplete).toBe(true);
  });

  it('rileva i nuovi articoli solo dal secondo refresh (coda dei guid visti)', async () => {
    seedOneFeed();
    const fetchSpy = vi.spyOn(RSSService, 'fetchAllFeeds');
    fetchSpy
      .mockResolvedValueOnce([makeNewsItem('g1', 'First')])
      .mockResolvedValueOnce([makeNewsItem('g1', 'First'), makeNewsItem('g2', 'Second')]);

    const { result } = renderHook(() => useAppState(messages));

    await act(async () => {
      await result.current.refreshNews();
    });
    // primo caricamento: nessuna notifica, i guid vengono solo registrati
    expect(result.current.notifications).toHaveLength(0);

    await act(async () => {
      await result.current.refreshNews();
    });

    expect(result.current.notifications).toHaveLength(1);
    expect(result.current.notifications[0].articleTitle).toBe('Second');
    expect(result.current.notifications[0].read).toBe(false);
  });
});
