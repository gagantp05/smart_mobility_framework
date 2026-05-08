import useSWR from "swr";
import { Alert } from "@/types";

const fetcher = (url: string) => fetch(url).then(r => r.json());

export function useAlerts(minSeverity = 1) {
  const { data, error, isLoading, mutate } = useSWR(
    `/api/alerts?minSeverity=${minSeverity}&limit=30`,
    fetcher,
    { refreshInterval: 20_000 }
  );

  return {
    alerts:    (data?.data ?? []) as Alert[],
    isLoading,
    isError:   !!error,
    refresh:   mutate,
  };
}