import { useState, useEffect, useCallback } from 'react';
import { useFS } from '@/hooks/useFS';
import { useFSPaths } from '@/hooks/useFSPaths';
import { DotAI } from '@/lib/DotAI';

/**
 * Hook to read and toggle the per-project "prompt caching" setting.
 *
 * With caching **off** (the default) the system prompt is rendered fresh on
 * every step — Marlowe's long-standing behaviour. With it **on**, the prompt is
 * rendered once per session and reused, and only changes to what it states
 * (date, deploy URL, repository URL) are reported as a system reminder. That
 * keeps the prompt byte-identical so the provider's cache keeps matching.
 *
 * Persisted to `.git/shakespeare/settings.json` in the project dir.
 */
export function usePromptCaching(projectId: string) {
  const { fs } = useFS();
  const { projectsPath } = useFSPaths();
  const [promptCaching, setPromptCachingState] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const cwd = `${projectsPath}/${projectId}`;

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      try {
        const dotAI = new DotAI(fs, cwd);
        const value = await dotAI.readPromptCaching();
        if (!cancelled) setPromptCachingState(value);
      } catch {
        if (!cancelled) setPromptCachingState(false);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [fs, cwd]);

  const setPromptCaching = useCallback(async (enabled: boolean) => {
    setPromptCachingState(enabled);
    try {
      const dotAI = new DotAI(fs, cwd);
      await dotAI.writePromptCaching(enabled);
    } catch (error) {
      console.warn('Failed to persist prompt caching setting:', error);
    }
  }, [fs, cwd]);

  return { promptCaching, setPromptCaching, isLoading };
}
