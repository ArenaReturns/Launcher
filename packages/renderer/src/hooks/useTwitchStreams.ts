import { useState, useEffect, useRef, useCallback } from "react";
import log from "@/utils/logger";
import type { TwitchStream, TwitchApiResponse } from "@/types";

export interface TwitchStreamsState {
  streams: TwitchStream[];
  streamCount: number;
  isLoading: boolean;
  error: string | null;
  refreshStreams: () => Promise<void>;
}

const REFRESH_INTERVAL = 60_000;

export const useTwitchStreams = (): TwitchStreamsState => {
  const [data, setData] = useState<TwitchApiResponse>({ streams: [], stream_count: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<AbortController | null>(null);

  const fetchStreams = useCallback(async (silent: boolean) => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    if (!silent) setIsLoading(true);

    try {
      const response = await fetch(
        "https://launcher.api.arenareturns.com/twitch/streams",
        { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]) }
      );
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);

      const result: TwitchApiResponse = await response.json();
      if (controller.signal.aborted) return;
      result.streams.sort((a, b) => b.viewer_count - a.viewer_count);
      setData(result);
      setError(null);
    } catch (err) {
      if (controller.signal.aborted) return;
      log.error("Failed to fetch Twitch streams:", err);
      setError(err instanceof Error ? err.message : "Unknown error occurred");
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setIsLoading(false);
      }
    }
  }, []);

  const refreshStreams = useCallback(() => fetchStreams(false), [fetchStreams]);

  useEffect(() => {
    void refreshStreams();
    const interval = window.setInterval(() => void fetchStreams(true), REFRESH_INTERVAL);
    return () => {
      window.clearInterval(interval);
      pending.current?.abort();
      pending.current = null;
    };
  }, [fetchStreams, refreshStreams]);

  return {
    streams: data.streams,
    streamCount: data.stream_count ?? data.streams.length,
    isLoading,
    error,
    refreshStreams,
  };
};
