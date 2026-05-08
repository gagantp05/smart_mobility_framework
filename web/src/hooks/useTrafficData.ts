import useSWR from "swr";
import { TrafficReading } from "@/types";

const fetcher = (url: string) => fetch(url).then(r => r.json());

export function useTrafficData(limit = 20) {
  const { data, error, isLoading, mutate } = useSWR(
    `/api/traffic?limit=${limit}`,
    fetcher,
    {
      refreshInterval: 30_000,    // poll every 30 seconds
      revalidateOnFocus: true,
    }
  );

  return {
    readings:  (data?.data ?? []) as TrafficReading[],
    isLoading,
    isError:   !!error,
    refresh:   mutate,
  };
}