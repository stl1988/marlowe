import { describe, it, expect } from 'vitest';
import { describeEnvironmentChanges, isSystemReminder, makeSystemReminder } from './systemReminder';
import type { PromptEnvironment } from './system';

const base: PromptEnvironment = {
  date: 'Saturday, December 19, 2026',
  repositoryUrl: undefined,
  deployedUrl: undefined,
};

describe('isSystemReminder', () => {
  it('recognizes a message made by makeSystemReminder', () => {
    expect(isSystemReminder(makeSystemReminder('The date changed.'))).toBe(true);
  });

  it('leaves real user text alone', () => {
    expect(isSystemReminder({ role: 'user', content: 'Please add a button' })).toBe(false);
  });

  it('does not match text that merely starts like a reminder', () => {
    // A user could paste anything; only a well-formed envelope counts.
    expect(isSystemReminder({ role: 'user', content: '<system-reminder>unterminated' })).toBe(false);
    expect(isSystemReminder({ role: 'user', content: 'text <system-reminder>a</system-reminder>' })).toBe(false);
  });

  it('ignores assistant and array content', () => {
    expect(isSystemReminder({ role: 'assistant', content: '<system-reminder>a</system-reminder>' })).toBe(false);
    expect(isSystemReminder({ role: 'user', content: [] })).toBe(false);
  });
});

describe('describeEnvironmentChanges', () => {
  it('says nothing when nothing changed', () => {
    // Silence is the point: an unchanged environment means the prompt stays
    // valid and no extra message is added to the history.
    expect(describeEnvironmentChanges(base, { ...base })).toBeUndefined();
  });

  it('reports a new date', () => {
    const text = describeEnvironmentChanges(base, { ...base, date: 'Sunday, December 20, 2026' });

    expect(text).toContain('Sunday, December 20, 2026');
  });

  it('reports a project becoming deployed', () => {
    const text = describeEnvironmentChanges(base, { ...base, deployedUrl: 'https://example.com' });

    expect(text).toContain('now deployed at https://example.com');
  });

  it('reports a project that stopped being deployed', () => {
    const text = describeEnvironmentChanges(
      { ...base, deployedUrl: 'https://example.com' },
      base,
    );

    expect(text).toContain('no longer deployed');
  });

  it('reports a repository URL appearing, with the edit button', () => {
    const text = describeEnvironmentChanges(base, {
      ...base,
      repositoryUrl: 'https://github.com/example/repo.git',
    });

    expect(text).toContain('https://github.com/example/repo.git');
    expect(text).toContain('Edit with Marlowe');
  });
});
