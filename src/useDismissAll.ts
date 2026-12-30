const dismissers = new Set<() => void>();

export function registerDismiss(dismiss: () => void): () => void {
  dismissers.add(dismiss);
  return () => {
    dismissers.delete(dismiss);
  };
}

function dismissAll(): void {
  let failure: { error: unknown } | undefined;
  for (const dismiss of [...dismissers]) {
    try {
      dismiss();
    } catch (error) {
      // Preserve the first thrown value, including undefined.
      failure ??= { error };
    }
  }
  if (failure) throw failure.error;
}

export function useDismissAll(): () => void {
  return dismissAll;
}
