/**
 * Apply local state immediately, then reconcile with the server response.
 * Rolls back to `previous` if the request fails.
 */
export async function optimisticUpdate<T>(options: {
  previous: T;
  next: T;
  setState: (value: T) => void;
  request: () => Promise<T>;
  onSuccess?: (data: T, previous: T) => void;
  onError?: (error: unknown, previous: T) => void;
}): Promise<{ ok: true; data: T } | { ok: false; error: unknown }> {
  const { previous, next, setState, request, onSuccess, onError } = options;
  setState(next);

  try {
    const data = await request();
    setState(data);
    onSuccess?.(data, previous);
    return { ok: true, data };
  } catch (error) {
    setState(previous);
    onError?.(error, previous);
    return { ok: false, error };
  }
}
