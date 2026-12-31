import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { COVER_LIMIT_MS, COVER_NAVIGATE_MS, SessionStartCover } from './session-start-cover';

const detail = { status: 'ok', data: { session: { id: 's1' } } };
const client = () => ({ request: jest.fn(async () => detail) }) as never;

describe('#1049: the cover between starting and the session', () => {
  let cover: SessionStartCover;
  beforeEach(() => { jest.useFakeTimers(); cover = new SessionStartCover(); });
  afterEach(() => { cover.reset(); jest.useRealTimers(); });

  it('one start at a time, and a start that ends with no session uncovers', () => {
    expect(cover.begin()).toBe(true);
    expect(cover.begin()).toBe(false);
    cover.cancel();
    expect(cover.getSnapshot().phase).toBe('idle');
    expect(cover.begin()).toBe(true);
  });

  it('hands the detail over once, only to that session and account', async () => {
    const mine = client();
    cover.begin(); cover.open(mine, 's1', () => {});
    expect(cover.takeDetail(client(), 's1')).toBeNull();
    expect(cover.takeDetail(mine, 's2')).toBeNull();
    await expect(cover.takeDetail(mine, 's1')).resolves.toBe(detail);
    expect(cover.takeDetail(mine, 's1')).toBeNull();
    expect((mine as { request: jest.Mock }).request).toHaveBeenCalledTimes(1);
  });

  it('navigates once covered, however slow the detail is', () => {
    const navigate = jest.fn(), slow = { request: () => new Promise(() => {}) } as never;
    cover.begin(); cover.open(slow, 's1', navigate);
    jest.advanceTimersByTime(COVER_NAVIGATE_MS - 1);
    expect(navigate).not.toHaveBeenCalled();
    // That same session, already mounted under another tab, can neither uncover nor stop the navigation.
    cover.reveal('s1');
    expect(cover.getSnapshot()).toEqual({ phase: 'opening', sessionId: null });
    jest.advanceTimersByTime(1);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(cover.getSnapshot()).toEqual({ phase: 'opening', sessionId: 's1' });
  });

  it('never stays for good if the session does not report back', () => {
    cover.begin(); cover.open(client(), 's1', () => {});
    jest.advanceTimersByTime(COVER_LIMIT_MS);
    expect(cover.getSnapshot().phase).toBe('idle');
  });

  it('a cancelled or reset start opens nothing', () => {
    const navigate = jest.fn();
    cover.open(client(), 's1', navigate); // nothing had started
    cover.begin(); cover.open(client(), 's1', navigate); cover.reset();
    jest.advanceTimersByTime(COVER_LIMIT_MS);
    expect(navigate).not.toHaveBeenCalled();
  });
});
