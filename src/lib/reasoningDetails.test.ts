import { describe, it, expect } from 'vitest';
import { mergeReasoningDetails, type ReasoningDetail } from './reasoningDetails';

describe('mergeReasoningDetails', () => {
  it('appends chunks that have no index', () => {
    const acc: ReasoningDetail[] = [];
    mergeReasoningDetails(acc, [{ type: 'reasoning.text', text: 'hello' }]);

    expect(acc).toHaveLength(1);
    expect(acc[0].text).toBe('hello');
  });

  it('joins streamed text pieces that share an index and type', () => {
    const acc: ReasoningDetail[] = [];
    mergeReasoningDetails(acc, [{ type: 'reasoning.text', index: 0, text: 'The ' }]);
    mergeReasoningDetails(acc, [{ type: 'reasoning.text', index: 0, text: 'answer ' }]);
    mergeReasoningDetails(acc, [{ type: 'reasoning.text', index: 0, text: 'is 42.' }]);

    expect(acc).toHaveLength(1);
    expect(acc[0].text).toBe('The answer is 42.');
  });

  it('keeps different indices as separate blocks', () => {
    const acc: ReasoningDetail[] = [];
    mergeReasoningDetails(acc, [
      { type: 'reasoning.text', index: 0, text: 'first' },
      { type: 'reasoning.text', index: 1, text: 'second' },
    ]);

    expect(acc).toHaveLength(2);
    expect(acc[0].text).toBe('first');
    expect(acc[1].text).toBe('second');
  });

  it('keeps different types at the same index separate', () => {
    const acc: ReasoningDetail[] = [];
    mergeReasoningDetails(acc, [
      { type: 'reasoning.text', index: 0, text: 'thinking' },
      { type: 'reasoning.encrypted', index: 0, data: 'ciphertext' },
    ]);

    expect(acc).toHaveLength(2);
  });

  it('joins encrypted data chunks', () => {
    const acc: ReasoningDetail[] = [];
    mergeReasoningDetails(acc, [{ type: 'reasoning.encrypted', index: 0, data: 'abc' }]);
    mergeReasoningDetails(acc, [{ type: 'reasoning.encrypted', index: 0, data: 'def' }]);

    expect(acc).toHaveLength(1);
    expect(acc[0].data).toBe('abcdef');
  });

  it('joins summary chunks', () => {
    const acc: ReasoningDetail[] = [];
    mergeReasoningDetails(acc, [{ type: 'reasoning.summary', index: 0, summary: 'A ' }]);
    mergeReasoningDetails(acc, [{ type: 'reasoning.summary', index: 0, summary: 'B' }]);

    expect(acc[0].summary).toBe('A B');
  });

  it('overwrites non-text fields such as the signature', () => {
    const acc: ReasoningDetail[] = [];
    mergeReasoningDetails(acc, [{ type: 'reasoning.text', index: 0, text: 't', signature: null }]);
    mergeReasoningDetails(acc, [{ type: 'reasoning.text', index: 0, signature: 'sig-abc' }]);

    expect(acc).toHaveLength(1);
    expect(acc[0].signature).toBe('sig-abc');
    expect(acc[0].text).toBe('t');
  });

  it('does not overwrite with undefined or null values', () => {
    const acc: ReasoningDetail[] = [];
    mergeReasoningDetails(acc, [{ type: 'reasoning.text', index: 0, text: 'keep', signature: 'keep-sig' }]);
    mergeReasoningDetails(acc, [{ type: 'reasoning.text', index: 0, text: ' more', signature: null }]);

    expect(acc[0].text).toBe('keep more');
    expect(acc[0].signature).toBe('keep-sig');
  });

  it('does not mutate the incoming chunks', () => {
    const acc: ReasoningDetail[] = [];
    const chunk: ReasoningDetail = { type: 'reasoning.text', index: 0, text: 'original' };
    mergeReasoningDetails(acc, [chunk]);

    acc[0].text = 'changed';

    expect(chunk.text).toBe('original');
  });
});
